"""Tests for tachi_llm_client.py provider-agnostic client."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

# Since the scripts directory might not be on sys.path, conftest.py usually adds it
# but we can resolve the import using importlib or direct import if script path is set.
# Let's import the client module from scripts.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import tachi_llm_client


def test_resolve_api_key():
    """Verify API key resolution logic."""
    # Priority 1: Argument
    assert tachi_llm_client.resolve_api_key("openai", "arg_key") == "arg_key"

    # Priority 2: Provider-specific env var
    with patch.dict(os.environ, {"OPENAI_API_KEY": "openai_env_key", "LLM_API_KEY": "fallback_key"}):
        assert tachi_llm_client.resolve_api_key("openai", None) == "openai_env_key"

    # Priority 3: Fallback generic env var
    with patch.dict(os.environ, {"LLM_API_KEY": "fallback_key"}):
        if "OPENAI_API_KEY" in os.environ:
            del os.environ["OPENAI_API_KEY"]
        assert tachi_llm_client.resolve_api_key("openai", None) == "fallback_key"


def test_resolve_base_url():
    """Verify base URL resolution logic."""
    assert tachi_llm_client.resolve_base_url("azure-openai", "url_arg") == "url_arg"

    with patch.dict(os.environ, {"AZURE_OPENAI_ENDPOINT": "env_endpoint"}):
        assert tachi_llm_client.resolve_base_url("azure-openai", None) == "env_endpoint"

    with patch.dict(os.environ, {"OPENAI_API_BASE": "openai_compat_base"}):
        assert tachi_llm_client.resolve_base_url("openai-compatible", None) == "openai_compat_base"


def test_get_provider():
    """Verify provider factory correctly resolves types."""
    provider = tachi_llm_client.get_provider("anthropic", "key", "model-name")
    assert isinstance(provider, tachi_llm_client.AnthropicProvider)
    assert provider.api_key == "key"
    assert provider.model == "model-name"

    provider = tachi_llm_client.get_provider("openai", "key", "gpt-4o")
    assert isinstance(provider, tachi_llm_client.OpenAIProvider)

    with pytest.raises(ValueError, match="Unsupported provider"):
        tachi_llm_client.get_provider("unsupported-one", "key", "model")


@patch("tachi_llm_client.make_post_request")
def test_anthropic_provider(mock_post):
    """Test Anthropic request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "content": [
                    {"type": "text", "text": "Anthropic success response text"}
                ]
            }
        ),
    )

    provider = tachi_llm_client.AnthropicProvider("key", "claude-3-5")
    res = provider.generate("system instructions", "user context", 100)

    assert res == "Anthropic success response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "https://api.anthropic.com/v1/messages"
    assert headers["x-api-key"] == "key"
    assert headers["anthropic-version"] == "2023-06-01"
    assert payload["model"] == "claude-3-5"
    assert payload["system"] == "system instructions"
    assert payload["messages"][0]["content"] == "user context"


@patch("tachi_llm_client.make_post_request")
def test_openai_provider(mock_post):
    """Test OpenAI request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "choices": [
                    {"message": {"content": "OpenAI response text"}}
                ]
            }
        ),
    )

    provider = tachi_llm_client.OpenAIProvider("key", "gpt-4o")
    res = provider.generate("system instructions", "user context", 100)

    assert res == "OpenAI response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "https://api.openai.com/v1/chat/completions"
    assert headers["Authorization"] == "Bearer key"
    assert payload["messages"][0]["content"] == "system instructions"
    assert payload["messages"][1]["content"] == "user context"


@patch("tachi_llm_client.make_post_request")
def test_gemini_provider(mock_post):
    """Test Gemini request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "candidates": [
                    {"content": {"parts": [{"text": "Gemini response text"}]}}
                ]
            }
        ),
    )

    provider = tachi_llm_client.GeminiProvider("key", "gemini-1.5")
    res = provider.generate("system instructions", "user context", 100)

    assert res == "Gemini response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5:generateContent?key=key"
    assert payload["systemInstruction"]["parts"][0]["text"] == "system instructions"
    assert payload["contents"][0]["parts"][0]["text"] == "user context"


@patch("tachi_llm_client.make_post_request")
def test_azure_openai_provider(mock_post):
    """Test Azure OpenAI request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "choices": [
                    {"message": {"content": "Azure response text"}}
                ]
            }
        ),
    )

    provider = tachi_llm_client.AzureOpenAIProvider(
        "key", "deployment-name", base_url="https://res.openai.azure.com", api_version="2024-05-01"
    )
    res = provider.generate("system instructions", "user context", 100)

    assert res == "Azure response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "https://res.openai.azure.com/openai/deployments/deployment-name/chat/completions?api-version=2024-05-01"
    assert headers["api-key"] == "key"


@patch("tachi_llm_client.make_post_request")
def test_openrouter_provider(mock_post):
    """Test OpenRouter request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "choices": [
                    {"message": {"content": "OpenRouter response text"}}
                ]
            }
        ),
    )

    provider = tachi_llm_client.OpenRouterProvider("key", "anthropic/claude-3")
    res = provider.generate("system instructions", "user context", 100)

    assert res == "OpenRouter response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "https://openrouter.ai/api/v1/chat/completions"
    assert headers["HTTP-Referer"] == "https://github.com/davidmatousek/tachi"


@patch("tachi_llm_client.make_post_request")
def test_ollama_provider(mock_post):
    """Test Ollama request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "message": {"content": "Ollama response text"}
            }
        ),
    )

    provider = tachi_llm_client.OllamaProvider(None, "llama3")
    res = provider.generate("system instructions", "user context", 100)

    assert res == "Ollama response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "http://localhost:11434/api/chat"
    assert payload["model"] == "llama3"


@patch("tachi_llm_client.make_post_request")
def test_openai_compatible_provider(mock_post):
    """Test generic OpenAI-Compatible request payload and parsing."""
    mock_post.return_value = (
        200,
        json.dumps(
            {
                "choices": [
                    {"message": {"content": "Compatible response text"}}
                ]
            }
        ),
    )

    provider = tachi_llm_client.OpenAICompatibleProvider("key", "model", base_url="http://custom:port/v1")
    res = provider.generate("system", "user", 100)

    assert res == "Compatible response text"
    mock_post.assert_called_once()
    args, _ = mock_post.call_args
    url, headers, payload, _ = args
    assert url == "http://custom:port/v1/chat/completions"


@patch("time.sleep")
@patch("tachi_llm_client.make_post_request")
def test_retry_on_rate_limit(mock_post, mock_sleep, tmp_path):
    """Verify that HTTP 429 triggers retry and backoff."""
    # First attempt: rate limited. Second attempt: success.
    mock_post.side_effect = [
        (429, json.dumps({"error": {"message": "Rate limit exceeded"}})),
        (200, json.dumps({"choices": [{"message": {"content": "Retry success text"}}]})),
    ]

    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=2,
    )

    rc = tachi_llm_client.run_client(args)

    assert rc == 0
    assert out_file.read_text(encoding="utf-8") == "Retry success text"
    assert mock_post.call_count == 2
    mock_sleep.assert_called_once_with(30)


@patch("tachi_llm_client.make_post_request")
def test_auth_failure(mock_post):
    """Verify that authentication errors fail immediately without retry."""
    mock_post.return_value = (401, json.dumps({"error": {"message": "Invalid key"}}))

    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output="dummy.txt",
        timeout=30,
        max_attempts=3,
    )

    rc = tachi_llm_client.run_client(args)

    assert rc == 1
    # Check that it did not retry
    assert mock_post.call_count == 1


@patch("time.sleep")
@patch("tachi_llm_client.make_post_request")
def test_retry_after_numeric(mock_post, mock_sleep, tmp_path):
    """Verify that a numeric Retry-After header is honored exactly."""
    def side_effect(*args, **kwargs):
        if mock_post.call_count == 1:
            tachi_llm_client._local_headers.value = {"retry-after": "15"}
            return (429, json.dumps({"error": "Rate limit"}))
        return (200, json.dumps({"choices": [{"message": {"content": "Success after retry"}}]}))
        
    mock_post.side_effect = side_effect
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=2,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    assert out_file.read_text(encoding="utf-8") == "Success after retry"
    mock_sleep.assert_called_once_with(15.0)


@patch("time.sleep")
@patch("tachi_llm_client.make_post_request")
def test_retry_after_fallback(mock_post, mock_sleep, tmp_path):
    """Verify that 429 response with no Retry-After header falls back to exponential backoff."""
    def side_effect(*args, **kwargs):
        if mock_post.call_count == 1:
            tachi_llm_client._local_headers.value = {}
            return (429, json.dumps({"error": "Rate limit"}))
        return (200, json.dumps({"choices": [{"message": {"content": "Success after retry"}}]}))
        
    mock_post.side_effect = side_effect
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=2,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    mock_sleep.assert_called_once_with(30.0)


@patch("time.sleep")
@patch("tachi_llm_client.make_post_request")
def test_retry_after_cap(mock_post, mock_sleep, tmp_path):
    """Verify that a Retry-After value exceeding the cap of 120s is clamped to 120s."""
    def side_effect(*args, **kwargs):
        if mock_post.call_count == 1:
            tachi_llm_client._local_headers.value = {"retry-after": "300"}
            return (429, json.dumps({"error": "Rate limit"}))
        return (200, json.dumps({"choices": [{"message": {"content": "Success after retry"}}]}))
        
    mock_post.side_effect = side_effect
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=2,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    mock_sleep.assert_called_once_with(120.0)


@patch("time.sleep")
@patch("tachi_llm_client.make_post_request")
def test_retry_after_malformed(mock_post, mock_sleep, tmp_path):
    """Verify that a malformed Retry-After header falls back to exponential backoff and doesn't crash."""
    def side_effect(*args, **kwargs):
        if mock_post.call_count == 1:
            tachi_llm_client._local_headers.value = {"retry-after": "invalid_seconds_string"}
            return (429, json.dumps({"error": "Rate limit"}))
        return (200, json.dumps({"choices": [{"message": {"content": "Success after retry"}}]}))
        
    mock_post.side_effect = side_effect
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=2,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    mock_sleep.assert_called_once_with(30.0)


@patch("time.sleep")
@patch("tachi_llm_client.make_post_request")
def test_retry_after_date(mock_post, mock_sleep, tmp_path):
    """Verify that a Retry-After header with HTTP-date format is parsed and honored."""
    import datetime
    import email.utils
    
    # Calculate a date 45 seconds in the future
    future_date = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(seconds=45)
    date_str = email.utils.format_datetime(future_date)
    
    def side_effect(*args, **kwargs):
        if mock_post.call_count == 1:
            tachi_llm_client._local_headers.value = {"retry-after": date_str}
            return (429, json.dumps({"error": "Rate limit"}))
        return (200, json.dumps({"choices": [{"message": {"content": "Success after retry"}}]}))
        
    mock_post.side_effect = side_effect
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="openai",
        model="gpt-4",
        system_prompt="system",
        user_prompt="user",
        max_tokens=100,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=2,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    assert mock_sleep.call_count == 1
    args, _ = mock_sleep.call_args
    sleep_val = args[0]
    assert 40.0 <= sleep_val <= 46.0


@patch("tachi_llm_client.make_post_request")
def test_max_tokens_clamped(mock_post, tmp_path, capsys):
    """Verify that max_tokens above ceiling gets clamped and a warning is printed."""
    mock_post.return_value = (200, json.dumps({"candidates": [{"content": {"parts": [{"text": "Success"}]}}]}))
    
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="gemini", # ceiling is 8192
        model="gemini-1.5",
        system_prompt="system",
        user_prompt="user",
        max_tokens=10000,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=1,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    
    # Check warning printed to stderr
    captured = capsys.readouterr()
    assert "exceeds the ceiling of 8192. Clamping to 8192." in captured.err
    
    # Check that make_post_request was called with clamped token count (8192)
    mock_post.assert_called_once()
    args_list, _ = mock_post.call_args
    payload = args_list[2]
    assert payload["generationConfig"]["maxOutputTokens"] == 8192


@patch("tachi_llm_client.make_post_request")
def test_max_tokens_not_clamped(mock_post, tmp_path, capsys):
    """Verify that max_tokens below ceiling is passed through unchanged and no warning is printed."""
    mock_post.return_value = (200, json.dumps({"candidates": [{"content": {"parts": [{"text": "Success"}]}}]}))
    
    out_file = tmp_path / "output.txt"
    args = argparse.Namespace(
        provider="gemini", # ceiling is 8192
        model="gemini-1.5",
        system_prompt="system",
        user_prompt="user",
        max_tokens=4000,
        api_key="key",
        base_url=None,
        api_version=None,
        output=str(out_file),
        timeout=30,
        max_attempts=1,
    )
    rc = tachi_llm_client.run_client(args)
    assert rc == 0
    
    # Check NO warning printed to stderr
    captured = capsys.readouterr()
    assert "exceeds the ceiling of" not in captured.err
    
    # Check that make_post_request was called with exact token count (4000)
    mock_post.assert_called_once()
    args_list, _ = mock_post.call_args
    payload = args_list[2]
    assert payload["generationConfig"]["maxOutputTokens"] == 4000


@patch("tachi_llm_client.make_post_request")
def test_max_tokens_no_ceiling(mock_post, tmp_path, capsys):
    """Verify that a provider not in PROVIDER_TOKEN_CEILINGS passes max_tokens through unchanged."""
    mock_post.return_value = (200, json.dumps({"candidates": [{"content": {"parts": [{"text": "Success"}]}}]}))
    
    original_ceilings = tachi_llm_client.PROVIDER_TOKEN_CEILINGS
    tachi_llm_client.PROVIDER_TOKEN_CEILINGS = {k: v for k, v in original_ceilings.items() if k != "gemini"}
    
    try:
        out_file = tmp_path / "output.txt"
        args = argparse.Namespace(
            provider="gemini",
            model="gemini-1.5",
            system_prompt="system",
            user_prompt="user",
            max_tokens=25000,
            api_key="key",
            base_url=None,
            api_version=None,
            output=str(out_file),
            timeout=30,
            max_attempts=1,
        )
        rc = tachi_llm_client.run_client(args)
        assert rc == 0
        
        captured = capsys.readouterr()
        assert "exceeds the ceiling" not in captured.err
        
        mock_post.assert_called_once()
        args_list, _ = mock_post.call_args
        payload = args_list[2]
        assert payload["generationConfig"]["maxOutputTokens"] == 25000
    finally:
        tachi_llm_client.PROVIDER_TOKEN_CEILINGS = original_ceilings


