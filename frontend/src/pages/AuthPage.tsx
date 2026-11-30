import { type FormEvent, useState } from "react";
import { Eye, EyeOff, Moon, Sun } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { Button, Card, FoshoLogo, Input, SegmentedControl } from "@/components/ds";

export function AuthPage() {
  const { setAuth, dark, toggleDark } = useAuthStore();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "signup") {
      if (!name.trim()) {
        setError("이름(닉네임)을 입력해 주세요.");
        return;
      }
      if (password.length < 8) {
        setError("비밀번호는 8자 이상이어야 합니다.");
        return;
      }
      if (password !== passwordConfirm) {
        setError("비밀번호 확인이 일치하지 않습니다.");
        return;
      }
    }

    setLoading(true);
    try {
      const res =
        mode === "signup"
          ? await api.signup({ email, name: name.trim(), password })
          : await api.login({ email, password });
      setAuth(res.access_token, res.user);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-primary flex flex-col justify-center px-4 py-8 safe-top safe-bottom">
      <div className="mx-auto w-full max-w-[420px]">
        <div className="flex items-center justify-between mb-6 px-1">
          <FoshoLogo size="md" />
          <Button variant="ghost" size="sm" onClick={toggleDark} aria-label="테마 전환">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        <Card padding="lg">
          <h1 className="text-[24px] leading-[32px] font-bold tracking-[-0.02em] whitespace-pre-line mb-5">
            {mode === "login"
              ? "다시 오셨네요!\n이메일로 로그인해요"
              : "나만의 자산관리,\n지금 바로 시작해요"}
          </h1>

          <SegmentedControl
            className="mb-5"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
            options={[
              { value: "login", label: "로그인" },
              { value: "signup", label: "회원가입" },
            ]}
          />

          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            {mode === "signup" && (
              <Input
                label="이름 (닉네임)"
                placeholder="홍길동"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}
            <Input
              label="이메일"
              type="email"
              placeholder="me@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label="비밀번호"
              type={showPw ? "text" : "password"}
              placeholder="8자 이상 입력해 주세요"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "비밀번호 숨기기" : "비밀번호 보기"}
                  className="p-1 cursor-pointer hover:text-primary"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />
            {mode === "signup" && (
              <Input
                label="비밀번호 확인"
                type={showPw ? "text" : "password"}
                placeholder="비밀번호를 한 번 더 입력해 주세요"
                autoComplete="new-password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                required
              />
            )}

            {error && (
              <div className="rounded-[12px] bg-rise-soft px-3.5 py-2.5 text-[13px] font-medium text-rise">
                {error}
              </div>
            )}

            <Button type="submit" size="lg" fullWidth loading={loading} className="mt-1">
              {mode === "login" ? "로그인" : "회원가입 완료"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
