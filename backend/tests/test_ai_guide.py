import os
from io import BytesIO
import json
import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError
from uuid import uuid4

from cryptography.fernet import Fernet

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("SECRET_KEY", "ai-guide-tests-only")
os.environ.setdefault("CONTACTS_ENCRYPTION_KEY", Fernet.generate_key().decode("ascii"))

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base
from app.routes import ai_guide
from app.schemas import AIReframeRequest


class AIGuideTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session = sessionmaker(bind=self.engine)()
        self.user = models.User(
            email=f"ai-{uuid4().hex}@example.com",
            username=f"ai_{uuid4().hex[:12]}",
            hashed_password="not-used",
        )
        self.session.add(self.user)
        self.session.commit()
        self.settings_patch = patch.object(ai_guide.settings, "GEMINI_API_KEY", "test-api-key")
        self.settings_patch.start()

    def tearDown(self):
        self.settings_patch.stop()
        self.session.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def test_sends_thought_to_mocked_gemini_and_only_stores_daily_count(self):
        mocked_response = MagicMock()
        mocked_response.__enter__.return_value.read.return_value = (
            b'{"candidates":[{"content":{"parts":[{"text":"Tiene sentido sentirte asi."}]}}]}'
        )

        with patch.object(ai_guide, "urlopen", return_value=mocked_response) as gemini:
            result = ai_guide.reframe_thought(
                AIReframeRequest(thought="Me preocupa no terminar mis pendientes."),
                current_user=self.user,
                db=self.session,
            )

        self.assertIn("Tiene sentido", result.response)
        self.assertFalse(result.is_crisis)
        self.assertEqual(gemini.call_args.kwargs["timeout"], ai_guide.GEMINI_TIMEOUT_SECONDS)
        request = gemini.call_args.args[0]
        self.assertEqual(request.get_header("X-goog-api-key"), "test-api-key")
        self.assertNotIn("key=", request.full_url)
        self.assertEqual(self.session.query(models.AIReframeDailyUsage).one().request_count, 1)

    def test_limits_generated_reflection_to_120_words(self):
        long_response = " ".join(["palabra"] * 125)
        mocked_response = MagicMock()
        mocked_response.__enter__.return_value.read.return_value = (
            (
                '{"candidates":[{"content":{"parts":[{"text":"'
                + long_response
                + '"}]}}]}'
            ).encode("utf-8")
        )

        with patch.object(ai_guide, "urlopen", return_value=mocked_response):
            result = ai_guide.reframe_thought(
                AIReframeRequest(thought="Me preocupa una conversación pendiente."),
                current_user=self.user,
                db=self.session,
            )

        self.assertEqual(len(result.response.split()), 120)

    def test_extracts_only_user_facing_text_from_response_parts(self):
        mocked_response = MagicMock()
        mocked_response.__enter__.return_value.read.return_value = json.dumps(
            {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"text": "Una idea ", "thought": True},
                                {"text": "para este momento."},
                            ]
                        }
                    }
                ]
            }
        ).encode("utf-8")

        with patch.object(ai_guide, "urlopen", return_value=mocked_response):
            result = ai_guide._generate_gemini_reflection("Un pensamiento", "test-api-key")

        self.assertEqual(result, "para este momento.")

    def test_logs_google_http_error_and_redacts_api_key(self):
        error_body = json.dumps(
            {"error": {"code": 403, "message": "Clave test-api-key sin permiso."}}
        ).encode("utf-8")
        http_error = HTTPError(
            "https://generativelanguage.googleapis.com/",
            403,
            "Forbidden",
            {},
            BytesIO(error_body),
        )

        with (
            patch.object(ai_guide, "urlopen", side_effect=http_error),
            patch.object(ai_guide.logger, "error") as log_error,
        ):
            with self.assertRaises(HTTPException) as error:
                ai_guide._generate_gemini_reflection("Un pensamiento", "test-api-key")

        self.assertEqual(error.exception.status_code, 502)
        log_error.assert_called_once()
        log_args = log_error.call_args.args
        self.assertIn(403, log_args)
        self.assertIn("[REDACTED]", str(log_args))
        self.assertNotIn("test-api-key", str(log_args))

    def test_crisis_message_skips_gemini_and_returns_support_resources(self):
        with patch.object(ai_guide, "urlopen") as gemini:
            result = ai_guide.reframe_thought(
                AIReframeRequest(thought="No quiero vivir y pienso en suicidarme."),
                current_user=self.user,
                db=self.session,
            )

        gemini.assert_not_called()
        self.assertTrue(result.is_crisis)
        self.assertTrue(result.support_resources)
        self.assertEqual(self.session.query(models.AIReframeDailyUsage).count(), 0)

    def test_enforces_daily_limit_for_each_user(self):
        mocked_response = MagicMock()
        mocked_response.__enter__.return_value.read.return_value = (
            b'{"candidates":[{"content":{"parts":[{"text":"Gracias por compartirlo."}]}}]}'
        )
        request = AIReframeRequest(thought="Me preocupa una conversación pendiente.")

        with patch.object(ai_guide, "urlopen", return_value=mocked_response):
            for _ in range(ai_guide.DAILY_REQUEST_LIMIT):
                ai_guide.reframe_thought(request, self.user, self.session)
            with self.assertRaises(HTTPException) as error:
                ai_guide.reframe_thought(request, self.user, self.session)

        self.assertEqual(error.exception.status_code, 429)
        usage = self.session.query(models.AIReframeDailyUsage).one()
        self.assertEqual(usage.request_count, ai_guide.DAILY_REQUEST_LIMIT)

    def test_disables_reflection_when_api_key_is_missing(self):
        with patch.object(ai_guide.settings, "GEMINI_API_KEY", None):
            with self.assertRaises(HTTPException) as error:
                ai_guide.reframe_thought(
                    AIReframeRequest(thought="Me preocupa una conversación pendiente."),
                    current_user=self.user,
                    db=self.session,
                )

        self.assertEqual(error.exception.status_code, 503)
        self.assertIn("GEMINI_API_KEY", error.exception.detail)
        self.assertEqual(self.session.query(models.AIReframeDailyUsage).count(), 0)

    def test_api_endpoint_requires_an_authenticated_session(self):
        endpoint = next(
            route for route in ai_guide.router.routes
            if route.path == "/api/ai/reframe"
        )
        dependencies = {dependency.call for dependency in endpoint.dependant.dependencies}
        self.assertIn(ai_guide.auth.get_current_user, dependencies)


if __name__ == "__main__":
    unittest.main()
