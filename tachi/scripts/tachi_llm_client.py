#!/usr/bin/env python3
"""Tachi LLM Client

A provider-agnostic wrapper for interacting with various LLM providers:
Anthropic, OpenAI, Gemini, Azure OpenAI, OpenRouter, Ollama, and OpenAI-Compatible APIs.
Uses only Python's standard libraries to ensure zero-dependency portability in target projects.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
import threading

_local_headers = threading.local()

PROVIDER_TOKEN_CEILINGS = {
    "anthropic": 64000,
    "openai": 16384,
    "gemini": 8192,
    "azure-openai": 16384,
    "openrouter": 65536,   # varies by routed model; claude-sonnet-4-5 supports up to 64k output tokens
    "ollama": 4096,        # conservative default; local models vary widely
    "openai-compatible": 4096,
}


def extract_message_content(msg: dict) -> str:
    """Safely extract string content from OpenAI/OpenRouter style message dictionary."""
    if not isinstance(msg, dict):
        return ""
    content = msg.get("content")
    if content is None:
        content = msg.get("reasoning") or msg.get("text") or ""
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict):
                parts.append(item.get("text", "") or item.get("content", ""))
            elif isinstance(item, str):
                parts.append(item)
        return "".join(parts)
    return str(content) if content is not None else ""


class BaseProvider:
    """Base class for all LLM provider integrations."""

    def __init__(
        self,
        api_key: str | None,
        model: str,
        base_url: str | None = None,
        api_version: str | None = None,
    ):
        self.api_key = api_key
        self.model = model
        self.base_url = base_url
        self.api_version = api_version

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        """Generate a response using the provider's API."""
        raise NotImplementedError("Subclasses must implement generate().")


class AnthropicProvider(BaseProvider):
    """Anthropic Messages API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        url = self.base_url or "https://api.anthropic.com/v1/messages"
        headers = {
            "Content-Type": "application/json",
            "x-api-key": self.api_key or "",
            "anthropic-version": "2023-06-01",
        }
        payload = {
            "model": self.model,
            "max_tokens": max_tokens,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = data.get("content", [])
                text_content = "".join(
                    [c["text"] for c in content if c.get("type") == "text"]
                )
                if not text_content:
                    raise ValueError("No text content found in response.")
                return text_content
            except Exception as e:
                raise ValueError(f"Failed to parse Anthropic response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "Anthropic")


class OpenAIProvider(BaseProvider):
    """OpenAI Chat Completions API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        url = self.base_url or "https://api.openai.com/v1/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key or ''}",
        }
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": max_tokens,
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = extract_message_content(data["choices"][0]["message"])
                if content is None:
                    content = ""
                return content
            except Exception as e:
                raise ValueError(f"Failed to parse OpenAI response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "OpenAI")


class GeminiProvider(BaseProvider):
    """Google Gemini Developer API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        model_path = self.model if self.model.startswith("models/") else f"models/{self.model}"
        
        # Build target URL. Key must be in the query parameters.
        if self.base_url:
            url = f"{self.base_url.rstrip('/')}/{model_path}:generateContent?key={self.api_key or ''}"
        else:
            url = f"https://generativelanguage.googleapis.com/v1beta/{model_path}:generateContent?key={self.api_key or ''}"
            
        headers = {
            "Content-Type": "application/json",
        }
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_prompt}],
                }
            ],
            "systemInstruction": {
                "parts": [{"text": system_prompt}],
            },
            "generationConfig": {
                "maxOutputTokens": max_tokens,
            },
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                return content if content is not None else ""
            except Exception as e:
                raise ValueError(f"Failed to parse Gemini response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "Gemini")


class AzureOpenAIProvider(BaseProvider):
    """Azure OpenAI Chat Completions API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        if not self.base_url:
            raise ValueError("Azure OpenAI requires a base URL (e.g. https://your-resource.openai.azure.com).")
            
        api_version = self.api_version or "2024-02-01"
        endpoint = self.base_url.rstrip("/")
        # The model parameter represents the deployment name in Azure OpenAI path
        url = f"{endpoint}/openai/deployments/{self.model}/chat/completions?api-version={api_version}"
        
        headers = {
            "Content-Type": "application/json",
            "api-key": self.api_key or "",
        }
        payload = {
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": max_tokens,
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = extract_message_content(data["choices"][0]["message"])
                return content if content is not None else ""
            except Exception as e:
                raise ValueError(f"Failed to parse Azure OpenAI response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "Azure OpenAI")


class OpenRouterProvider(BaseProvider):
    """OpenRouter Chat Completions API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        url = self.base_url or "https://openrouter.ai/api/v1/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key or ''}",
            "HTTP-Referer": "https://github.com/davidmatousek/tachi",
            "X-Title": "Tachi",
        }
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": max_tokens,
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = extract_message_content(data["choices"][0]["message"])
                return content if content is not None else ""
            except Exception as e:
                raise ValueError(f"Failed to parse OpenRouter response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "OpenRouter")


class OllamaProvider(BaseProvider):
    """Local Ollama chat API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        url = self.base_url or "http://localhost:11434/api/chat"
        headers = {
            "Content-Type": "application/json",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
            
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "stream": False,
            "options": {
                "num_predict": max_tokens,
            },
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = data["message"]["content"]
                return content if content is not None else ""
            except Exception as e:
                raise ValueError(f"Failed to parse Ollama response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "Ollama")


class OpenAICompatibleProvider(BaseProvider):
    """Generic OpenAI-Compatible API integration."""

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        timeout: int = 300,
    ) -> str:
        if not self.base_url:
            raise ValueError("OpenAI-Compatible provider requires a base URL.")
            
        # Ensure url ends with chat/completions if not already specified
        endpoint = self.base_url.rstrip("/")
        if not endpoint.endswith("/chat/completions"):
            url = f"{endpoint}/chat/completions"
        else:
            url = endpoint
            
        headers = {
            "Content-Type": "application/json",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
            
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": max_tokens,
        }
        
        status, response_body = make_post_request(url, headers, payload, timeout)
        
        if status == 200:
            try:
                data = json.loads(response_body)
                content = extract_message_content(data["choices"][0]["message"])
                return content if content is not None else ""
            except Exception as e:
                raise ValueError(f"Failed to parse response: {e}. Raw response: {response_body}")
        else:
            raise HTTPErrorWrapper(status, response_body, "OpenAI-Compatible")


def parse_retry_after(value: str | None) -> float | None:
    """Parse the HTTP Retry-After header string.
    
    Can be a number of seconds (int/float) or an RFC 7231 HTTP-date string.
    Returns float seconds if valid, or None.
    """
    if not value:
        return None
    
    value = value.strip()
    # Try parsing as number of seconds
    try:
        seconds = float(value)
        if seconds >= 0:
            return seconds
    except ValueError:
        pass

    # Try parsing as HTTP-date (RFC 7231 / RFC 2822 / RFC 9110)
    try:
        import email.utils
        import datetime
        dt = email.utils.parsedate_to_datetime(value)
        if dt.tzinfo is None:
            now = datetime.datetime.now()
        else:
            now = datetime.datetime.now(datetime.timezone.utc)
        diff = (dt - now).total_seconds()
        if diff >= 0:
            return diff
    except Exception:
        pass

    return None


class HTTPErrorWrapper(Exception):
    """Custom exception class to encapsulate API failures with details."""

    def __init__(self, code: int, body: str, provider_name: str, headers: dict[str, str] | None = None):
        self.code = code
        self.body = body
        self.provider_name = provider_name
        self.headers = headers or getattr(_local_headers, "value", {})
        
        # Parse retry_after
        self.retry_after = parse_retry_after(self.headers.get("retry-after"))
        
        # Try to extract a clean error message from JSON responses
        try:
            err_data = json.loads(body)
            # Handle common error formats
            if "error" in err_data:
                if isinstance(err_data["error"], dict):
                    self.message = err_data["error"].get("message", body)
                else:
                    self.message = str(err_data["error"])
            elif "message" in err_data:
                self.message = err_data["message"]
            else:
                self.message = body
        except Exception:
            self.message = body
            
        super().__init__(f"{provider_name} API returned HTTP {code}: {self.message}")


def make_post_request(
    url: str, headers: dict[str, str], payload: dict, timeout: int
) -> tuple[int, str]:
    """Helper method using urllib to make a POST request."""
    # Reset last headers
    _local_headers.value = {}
    data_bytes = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data_bytes, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            resp_headers = {k.lower(): v for k, v in response.headers.items()}
            _local_headers.value = resp_headers
            return response.getcode(), response.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        resp_headers = {k.lower(): v for k, v in e.headers.items()}
        _local_headers.value = resp_headers
        return e.code, e.read().decode("utf-8")
    except urllib.error.URLError as e:
        # Wrap connection/socket timeouts nicely
        reason = str(e.reason)
        if "timed out" in reason.lower():
            raise TimeoutError(f"Request to {url} timed out: {reason}")
        raise ConnectionError(f"Failed to reach server at {url}: {reason}")


def resolve_api_key(provider: str, key_arg: str | None) -> str | None:
    """Resolve API key from argument or environment variables in priority order."""
    if key_arg:
        return key_arg
        
    env_vars = {
        "anthropic": ["ANTHROPIC_API_KEY", "LLM_API_KEY"],
        "openai": ["OPENAI_API_KEY", "LLM_API_KEY"],
        "gemini": ["GEMINI_API_KEY", "LLM_API_KEY"],
        "azure-openai": ["AZURE_OPENAI_API_KEY", "LLM_API_KEY"],
        "openrouter": ["OPENROUTER_API_KEY", "LLM_API_KEY"],
        "ollama": ["OLLAMA_API_KEY", "LLM_API_KEY"],
        "openai-compatible": ["OPENAI_COMPATIBLE_API_KEY", "LLM_API_KEY"],
    }
    
    for var in env_vars.get(provider, ["LLM_API_KEY"]):
        val = os.environ.get(var)
        if val:
            return val
    return None


def resolve_base_url(provider: str, url_arg: str | None) -> str | None:
    """Resolve API Base URL from argument or environment variables."""
    if url_arg:
        return url_arg
        
    env_vars = {
        "azure-openai": ["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_BASE"],
        "openai-compatible": ["OPENAI_API_BASE", "OPENAI_BASE_URL"],
        "ollama": ["OLLAMA_HOST", "OLLAMA_BASE_URL"],
    }
    
    for var in env_vars.get(provider, []):
        val = os.environ.get(var)
        if val:
            return val
    return None


def resolve_api_version(provider: str, ver_arg: str | None) -> str | None:
    """Resolve API version for specific providers (like Azure)."""
    if ver_arg:
        return ver_arg
        
    if provider == "azure-openai":
        return os.environ.get("AZURE_OPENAI_API_VERSION")
    return None


def load_prompt(value: str) -> str:
    """Load prompt content either from raw text or a file path."""
    if os.path.exists(value):
        with open(value, "r", encoding="utf-8") as f:
            return f.read()
    return value


def get_provider(
    provider_name: str,
    api_key: str | None,
    model: str,
    base_url: str | None = None,
    api_version: str | None = None,
) -> BaseProvider:
    """Factory function to get the appropriate provider instance."""
    providers = {
        "anthropic": AnthropicProvider,
        "openai": OpenAIProvider,
        "gemini": GeminiProvider,
        "azure-openai": AzureOpenAIProvider,
        "openrouter": OpenRouterProvider,
        "ollama": OllamaProvider,
        "openai-compatible": OpenAICompatibleProvider,
    }
    
    if provider_name not in providers:
        raise ValueError(
            f"Unsupported provider: '{provider_name}'. Supported: {list(providers.keys())}"
        )
        
    return providers[provider_name](api_key, model, base_url, api_version)


def run_client(args: argparse.Namespace) -> int:
    """Executes the LLM generation request with retry/backoff logic."""
    try:
        system_prompt = load_prompt(args.system_prompt)
        user_prompt = load_prompt(args.user_prompt)
    except Exception as e:
        print(f"::error::Failed to load system or user prompt: {e}", file=sys.stderr)
        return 1

    api_key = resolve_api_key(args.provider, args.api_key)
    base_url = resolve_base_url(args.provider, args.base_url)
    api_version = resolve_api_version(args.provider, args.api_version)

    # Validate API key requirements (Ollama does not strictly require one)
    if args.provider != "ollama" and not api_key:
        print(
            f"::error::API key for provider '{args.provider}' is missing. "
            "Please configure the environment variables or pass it via --api-key.",
            file=sys.stderr,
        )
        return 1

    try:
        provider = get_provider(
            args.provider, api_key, args.model, base_url, api_version
        )
    except ValueError as e:
        print(f"::error::{e}", file=sys.stderr)
        return 1

    # Check and clamp max_tokens if it exceeds the provider ceiling
    ceiling = PROVIDER_TOKEN_CEILINGS.get(args.provider)
    clamped_max_tokens = args.max_tokens
    if ceiling is not None and args.max_tokens > ceiling:
        clamped_max_tokens = ceiling
        print(
            f"::warning::Requested max_tokens ({args.max_tokens}) for provider '{args.provider}' "
            f"(model: {args.model}) exceeds the ceiling of {ceiling}. Clamping to {ceiling}.",
            file=sys.stderr,
        )

    # Retry loop configuration
    max_attempts = args.max_attempts
    attempt = 1
    backoff = 30  # starting backoff sleep time in seconds

    while attempt <= max_attempts:
        try:
            print(
                f"Invoking {args.provider} API (model: {args.model}, "
                f"max_tokens: {clamped_max_tokens}, attempt: {attempt}/{max_attempts})...",
                file=sys.stderr,
            )
            
            output = provider.generate(
                system_prompt, user_prompt, clamped_max_tokens, args.timeout
            )
            
            if output is None:
                output = ""
            
            # Write out result
            with open(args.output, "w", encoding="utf-8") as f:
                f.write(output)
            
            print("Response successfully received and saved.", file=sys.stderr)
            return 0

        except HTTPErrorWrapper as e:
            # Handle rate limiting (HTTP 429) and server errors (HTTP 5xx) with retry
            if e.code == 429:
                if attempt < max_attempts:
                    sleep_time = None
                    source = "local backoff schedule"
                    if e.retry_after is not None and e.retry_after > 0:
                        if e.retry_after > 120.0:
                            sleep_time = 120.0
                            source = "provider Retry-After header (capped)"
                            print(
                                f"::warning::Retry-After value {e.retry_after}s exceeded 120s cap. Clamping to 120.0s.",
                                file=sys.stderr,
                            )
                        else:
                            sleep_time = float(e.retry_after)
                            source = "provider Retry-After header"
                    
                    if sleep_time is None:
                        sleep_time = float(backoff * (2 ** (attempt - 1)))
                        source = "local backoff schedule"

                    print(
                        f"::warning::Rate limited (HTTP 429) by {args.provider}. "
                        f"Retrying in {sleep_time}s (source: {source})...",
                        file=sys.stderr,
                    )
                    time.sleep(sleep_time)
                    attempt += 1
                    continue
                else:
                    print(
                        f"::error::Rate limited (HTTP 429) after {max_attempts} attempts. "
                        "Throttling by LLM provider.",
                        file=sys.stderr,
                    )
                    return 1
            elif e.code in [500, 502, 503, 504]:
                if attempt < max_attempts:
                    print(
                        f"::warning::Server error (HTTP {e.code}) from {args.provider}. "
                        "Retrying in 5s...",
                        file=sys.stderr,
                    )
                    time.sleep(5)
                    attempt += 1
                    continue
                else:
                    print(f"::error::{e}", file=sys.stderr)
                    return 1
            elif e.code in [401, 403]:
                print(
                    f"::error::Authentication failed for {args.provider}. "
                    "Verify your API key is correctly configured.",
                    file=sys.stderr,
                )
                return 1
            else:
                print(f"::error::{e}", file=sys.stderr)
                return 1

        except TimeoutError as e:
            print(f"::error::Request timed out: {e}", file=sys.stderr)
            return 1
        except ConnectionError as e:
            print(f"::error::Connection failed: {e}", file=sys.stderr)
            return 1
        except Exception as e:
            print(f"::error::Unexpected error: {e}", file=sys.stderr)
            return 1

    return 1


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tachi LLM Client for provider-agnostic threat modeling orchestration."
    )
    parser.add_argument(
        "--provider",
        required=True,
        choices=[
            "anthropic",
            "openai",
            "gemini",
            "azure-openai",
            "openrouter",
            "ollama",
            "openai-compatible",
        ],
        help="LLM provider name",
    )
    parser.add_argument(
        "--model",
        required=True,
        help="Model name (e.g. claude-sonnet-4-20250514, gpt-4o, etc.)",
    )
    parser.add_argument(
        "--system-prompt",
        required=True,
        help="System prompt content or path to system prompt file",
    )
    parser.add_argument(
        "--user-prompt",
        required=True,
        help="User prompt content or path to user prompt file",
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=16384,
        help="Maximum tokens for output generation (default: 16384)",
    )
    parser.add_argument(
        "--api-key",
        help="API Key for the provider (overrides env variables)",
    )
    parser.add_argument(
        "--base-url",
        help="Custom base endpoint URL",
    )
    parser.add_argument(
        "--api-version",
        help="API version string (specifically for Azure OpenAI)",
    )
    parser.add_argument(
        "--output",
        required=True,
        help="Output file path where response should be written",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=300,
        help="Timeout in seconds per API request (default: 300)",
    )
    parser.add_argument(
        "--max-attempts",
        type=int,
        default=2,
        help="Maximum attempts/retries for 429 rate limit (default: 2)",
    )
    
    sys.exit(run_client(parser.parse_args()))


if __name__ == "__main__":
    main()
