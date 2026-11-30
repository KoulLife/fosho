import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Home,
  LogOut,
  Moon,
  PieChart,
  Smartphone,
  Sun,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { AppShell, Button, FoshoLogo } from "@/components/ds";
import { QuickTxSheet } from "@/components/QuickTxSheet";
import { AuthPage } from "@/pages/AuthPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { AccountsPage } from "@/pages/AccountsPage";
import { TransactionsPage } from "@/pages/TransactionsPage";
import { BudgetsPage } from "@/pages/BudgetsPage";
import { IngestPage } from "@/pages/IngestPage";

type TabId = "home" | "accounts" | "transactions" | "budgets" | "ingest";

export default function App() {
  const { token, user, dark, setUser, logout, toggleDark } = useAuthStore();
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [quickTxOpen, setQuickTxOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const meQuery = useQuery({
    queryKey: ["me", token],
    queryFn: api.me,
    enabled: Boolean(token) && !user,
    retry: false,
  });

  useEffect(() => {
    if (meQuery.data) setUser(meQuery.data);
    if (meQuery.isError) logout();
  }, [meQuery.data, meQuery.isError, setUser, logout]);

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: api.listAccounts,
    enabled: Boolean(token && (user || meQuery.data)),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: api.listCategories,
    enabled: Boolean(token && (user || meQuery.data)),
  });

  if (!token) {
    return <AuthPage />;
  }

  const navItems = [
    { id: "home", label: "홈", icon: <Home className="h-5 w-5" /> },
    { id: "accounts", label: "자산", icon: <Wallet className="h-5 w-5" /> },
    { id: "transactions", label: "거래", icon: <ArrowLeftRight className="h-5 w-5" /> },
    { id: "budgets", label: "예산", icon: <PieChart className="h-5 w-5" /> },
    { id: "ingest", label: "자동수집", icon: <Smartphone className="h-5 w-5" /> },
  ];

  const headerActions = (
    <div className="flex items-center md:flex-col md:items-stretch gap-1.5">
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleDark}
        aria-label="테마 전환"
        className="md:justify-start"
      >
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        <span className="hidden md:inline">{dark ? "라이트 모드" : "다크 모드"}</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={logout}
        aria-label="로그아웃"
        className="md:justify-start text-tertiary hover:text-rise"
      >
        <LogOut className="h-4 w-4" />
        <span className="hidden md:inline">
          로그아웃{user?.name ? ` (${user.name})` : ""}
        </span>
      </Button>
    </div>
  );

  return (
    <>
      <AppShell
        brand={<FoshoLogo size="sm" />}
        navItems={navItems}
        activeNavId={activeTab}
        onSelectNav={(id) => setActiveTab(id as TabId)}
        headerActions={headerActions}
      >
        {activeTab === "home" && (
          <DashboardPage
            onOpenQuickTx={() => setQuickTxOpen(true)}
            onGoAccounts={() => setActiveTab("accounts")}
          />
        )}
        {activeTab === "accounts" && <AccountsPage />}
        {activeTab === "transactions" && (
          <TransactionsPage onOpenQuickTx={() => setQuickTxOpen(true)} />
        )}
        {activeTab === "budgets" && <BudgetsPage />}
        {activeTab === "ingest" && <IngestPage />}
      </AppShell>

      <QuickTxSheet
        open={quickTxOpen}
        onClose={() => setQuickTxOpen(false)}
        accounts={accounts}
        categories={categories}
      />
    </>
  );
}
