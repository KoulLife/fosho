import { type ChangeEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, RefreshCw, Send, Smartphone, Upload } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/components/ds";

export function IngestPage() {
  const qc = useQueryClient();
  const { user, setUser } = useAuthStore();
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [sampleSms, setSampleSms] = useState(
    "[Web발신] 신한카드승인 홍*동 5,800원 일시불 11/30 14:20 스타벅스강남점"
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: api.listAccounts,
  });
  const { data: logs = [] } = useQuery({
    queryKey: ["ingest-logs"],
    queryFn: api.listIngestLogs,
  });

  const targetAccountId = selectedAccountId || accounts[0]?.id || "";

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["transactions"] });
    qc.invalidateQueries({ queryKey: ["accounts"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
    qc.invalidateQueries({ queryKey: ["budgets"] });
    qc.invalidateQueries({ queryKey: ["ingest-logs"] });
  };

  const testWebhook = useMutation({
    mutationFn: () =>
      api.testWebhook({ text: sampleSms, account_id: targetAccountId || null }),
    onSuccess: (res) => {
      setFeedback(`[${res.status}] ${res.message}`);
      invalidateAll();
    },
    onError: (err) => {
      setFeedback(err instanceof ApiError ? err.message : "테스트 실패");
    },
  });

  const uploadFile = useMutation({
    mutationFn: (file: File) => api.uploadStatement(targetAccountId, file),
    onSuccess: (res) => {
      setFeedback(`명세서 업로드 완료: ${res.message}`);
      invalidateAll();
    },
    onError: (err) => {
      setFeedback(err instanceof ApiError ? err.message : "파일 업로드 실패");
    },
  });

  const rotateToken = useMutation({
    mutationFn: api.rotateWebhookToken,
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      setFeedback("Webhook 토큰이 재발급되었습니다.");
    },
  });

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!targetAccountId) {
      setFeedback("먼저 '자산' 탭에서 계좌를 1개 이상 추가해 주세요.");
      return;
    }
    uploadFile.mutate(file);
    e.target.value = "";
  }

  async function copyToken() {
    if (!user?.webhook_token) return;
    await navigator.clipboard.writeText(user.webhook_token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em]">자동수집 · 명세서</h1>
        <p className="text-[13px] text-tertiary">
          iOS 단축어 실시간 Webhook과 한국 은행·카드 CSV/Excel 업로드를 설정해요.
        </p>
      </div>

      {feedback && (
        <div className="rounded-[14px] bg-brand-soft px-4 py-3 text-[13px] font-semibold text-brand">
          {feedback}
        </div>
      )}

      {/* Target Account Selector */}
      {accounts.length > 0 && (
        <Card padding="sm">
          <label className="text-[13px] font-semibold text-secondary block mb-1.5">
            수집 대상 계좌
          </label>
          <select
            value={targetAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="h-11 w-full rounded-[12px] bg-elevated px-3 text-[15px] border border-border-subtle"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Card>
      )}

      {/* iOS Shortcuts Webhook Card */}
      <Card padding="lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-brand" />
            <div>
              <CardTitle>iOS 단축어 실시간 수집 (Webhook)</CardTitle>
              <CardDescription>
                아이폰 단축어 자동화 → 문자/Apple Pay 결제 시 POST /api/v1/ingest/webhook
              </CardDescription>
            </div>
          </div>
          <Badge tone="brand">iOS 추천</Badge>
        </CardHeader>

        <div className="rounded-[14px] bg-elevated p-3.5 mb-4 flex flex-col gap-2">
          <div className="text-[12px] font-semibold text-tertiary">
            헤더: <code className="text-primary">X-Webhook-Token</code>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate text-[13px] font-mono bg-surface px-3 py-2 rounded-[10px] border border-border-subtle">
              {user?.webhook_token ?? "..."}
            </code>
            <Button variant="secondary" size="sm" onClick={copyToken}>
              <Copy className="h-4 w-4" />
              {copied ? "복사됨" : "복사"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              loading={rotateToken.isPending}
              onClick={() => rotateToken.mutate()}
              aria-label="토큰 재발급"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <Input
            label="문자/알림 파싱 바로 테스트하기"
            value={sampleSms}
            onChange={(e) => setSampleSms(e.target.value)}
          />
          <Button
            variant="soft"
            loading={testWebhook.isPending}
            onClick={() => testWebhook.mutate()}
          >
            <Send className="h-4 w-4" />
            테스트 전송 (자동 분류 + 중복 차단 확인)
          </Button>
        </div>
      </Card>

      {/* CSV / Excel Upload Card */}
      <Card padding="lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-positive" />
            <div>
              <CardTitle>은행·카드 명세서 업로드</CardTitle>
              <CardDescription>
                UTF-8 / CP949(EUC-KR) CSV 및 Excel(.xlsx) 자동 인식 + 중복 거래 무시
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <label className="flex flex-col items-center justify-center gap-2 rounded-[16px] border-2 border-dashed border-border-strong bg-elevated py-8 px-4 cursor-pointer hover:border-brand transition-colors">
          <Upload className="h-6 w-6 text-brand" />
          <span className="text-[14px] font-semibold text-primary">
            {uploadFile.isPending ? "업로드 및 파싱 중..." : "CSV 또는 XLSX 파일 선택"}
          </span>
          <span className="text-[12px] text-tertiary">
            컬럼 예: 거래일시, 가맹점(적요), 출금, 입금, 메모
          </span>
          <input
            type="file"
            accept=".csv,.xlsx"
            className="hidden"
            onChange={handleFileChange}
            disabled={uploadFile.isPending}
          />
        </label>
      </Card>

      {/* Recent Ingest Logs */}
      <Card>
        <CardHeader>
          <CardTitle>수집 로그</CardTitle>
          <Badge tone="neutral">{logs.length}건</Badge>
        </CardHeader>
        {logs.length === 0 ? (
          <p className="text-[13px] text-tertiary py-4 text-center">
            아직 자동수집 이력이 없습니다.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-border-subtle/60">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 py-2.5 text-[13px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-primary truncate">{log.summary}</div>
                  <div className="text-[12px] text-tertiary">
                    {log.channel} · {log.created_at.slice(0, 16).replace("T", " ")}
                  </div>
                </div>
                <Badge
                  tone={
                    log.status === "imported"
                      ? "positive"
                      : log.status === "duplicate"
                        ? "warning"
                        : "rise"
                  }
                >
                  {log.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
