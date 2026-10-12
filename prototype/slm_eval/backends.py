"""모델 백엔드. 모두 generate(system, user, schema|None) -> (raw_text, info) 형태.
 - openai: OpenAI 호환 엔드포인트 (Ollama http://localhost:11434/v1, vLLM, LM Studio 등)
 - anthropic: Claude 기준선
"""
import os, time
import httpx


class OpenAICompat:
    def __init__(self, model: str, base_url: str | None = None, api_key: str | None = None,
                 constrain: bool = False, temperature: float = 0.2, max_tokens: int = 400):
        self.model, self.constrain, self.temperature, self.max_tokens = model, constrain, temperature, max_tokens
        self.base_url = (base_url or os.environ.get("OPENAI_BASE_URL") or "http://localhost:11434/v1").rstrip("/")
        self.headers = {"Authorization": f"Bearer {api_key or os.environ.get('OPENAI_API_KEY', 'ollama')}"}
        self.client = httpx.Client(timeout=300)

    def generate(self, system, user, schema):
        body = {"model": self.model, "temperature": self.temperature, "max_tokens": self.max_tokens,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        if self.constrain and schema:
            body["response_format"] = {"type": "json_schema",
                                       "json_schema": {"name": "coach", "schema": schema, "strict": True}}
        t = time.perf_counter()
        r = self.client.post(f"{self.base_url}/chat/completions", json=body, headers=self.headers)
        r.raise_for_status()
        elapsed = time.perf_counter() - t
        data = r.json()
        usage = data.get("usage") or {}
        return data["choices"][0]["message"]["content"] or "", {
            "latency_s": elapsed, "in_tokens": usage.get("prompt_tokens"), "out_tokens": usage.get("completion_tokens")}


class AnthropicBackend:
    def __init__(self, model: str, constrain: bool = False, max_tokens: int = 400):
        import anthropic
        self.model, self.constrain, self.max_tokens = model, constrain, max_tokens
        self.client = anthropic.Anthropic()

    def generate(self, system, user, schema):
        kw = {}
        if self.constrain and schema:
            kw["output_config"] = {"format": {"type": "json_schema", "schema": schema}}
        t = time.perf_counter()
        resp = self.client.messages.create(model=self.model, max_tokens=self.max_tokens, system=system,
                                           messages=[{"role": "user", "content": user}], **kw)
        elapsed = time.perf_counter() - t
        return "".join(b.text for b in resp.content if b.type == "text"), {
            "latency_s": elapsed, "in_tokens": resp.usage.input_tokens, "out_tokens": resp.usage.output_tokens}


def make(spec: str, constrain: bool):
    """'ollama:qwen2.5:1.5b-instruct' / 'openai:<model>' / 'anthropic:claude-haiku-4-5' 형태의 모델 지정."""
    kind, _, model = spec.partition(":")
    if kind in ("ollama", "openai"):
        return OpenAICompat(model, constrain=constrain)
    if kind == "anthropic":
        return AnthropicBackend(model, constrain=constrain)
    raise SystemExit(f"알 수 없는 백엔드: {spec}")
