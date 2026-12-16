import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CurrencyProvider } from "@/contexts/CurrencyContext";
import { MonthYearProvider } from "@/contexts/MonthYearContext";
import { BetaFeaturesProvider } from "@/contexts/BetaFeaturesContext";
import { CurrentValueProvider } from "@/contexts/CurrentValueContext";
import { InvestmentPrefsProvider } from "@/contexts/InvestmentPrefsContext";
import { PageAccessProvider, usePageAccess } from "@/contexts/PageAccessContext";
import { pageForPath } from "@/lib/pageSettings";
import { useLedgerFlagsSync } from "@/hooks/useLedgerFlagsSync";
// Keeps the ledger month flags (settled / hidden) synced from the cloud app-wide.
const LedgerFlagsSync = () => { useLedgerFlagsSync(); return null; };
import BetaFeaturesPage from "@/pages/BetaFeatures";
import TripsPage from "@/pages/Trips";
import "@/contexts/AppearanceContext";
import AppLayout from "@/components/AppLayout";
import NetWorth from "@/pages/NetWorth";
import Auth from "@/pages/Auth";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import SalaryBudgetPage from "@/pages/SalaryBudget";
import IncomingPage from "@/pages/Incoming";
import TransactionsPage from "@/pages/Transactions";
import TransactionFormPage from "@/pages/TransactionForm";
import TransactionDetailPage from "@/pages/TransactionDetail";
import OutgoingPage from "@/pages/Outgoing";
import SavingsPage from "@/pages/Savings";
import SavingsThisMonth from "@/pages/SavingsThisMonth";
import SavingsAllTime from "@/pages/SavingsAllTime";
import ProfilePage from "@/pages/Profile";
import MenuPage from "@/pages/MenuPage";
import BudgetEntryForm from "@/pages/BudgetEntryForm";
import Founder from "@/pages/Founder";
import LedgerPage from "@/pages/LedgerPage";
import AppearancePage from "@/pages/AppearancePage";
import ScanReceiptPage from "@/pages/ScanReceiptPage";
import LedgerEntryPage from "@/pages/LedgerEntryPage";
import Investments from "@/pages/Investments";
import Portfolio from "@/pages/Portfolio";
import Calculators from "@/pages/Calculators";
import Splits from "@/pages/Splits";
import TripPage from "@/pages/TripPage";
import Friends from "@/pages/Friends";
import BigSpendings from "@/pages/BigSpendings";
import BigSpendingEntry from "@/pages/BigSpendingEntry";
import BigSpendingCategoriesPage from "@/pages/BigSpendingCategories";
import ShareReceive from "@/pages/ShareReceive";
import ShareSetup from "@/pages/ShareSetup";
import UnsettledInbox from "@/pages/UnsettledInbox";
import FriendsActivity from "@/pages/FriendsActivity";
import UndoHistory from "@/pages/UndoHistory";
import PageSettingsPage from "@/pages/PageSettings";
import { actionHistoryUser } from "@/lib/actionHistory";

import WelcomeSplash from "@/components/WelcomeSplash";
import AppLock from "@/components/AppLock";
import NotFound from "./pages/NotFound.tsx";
import ScrollToTop from "@/components/ScrollToTop";

const queryClient = new QueryClient();

// Keeps the undo/redo history scoped to the signed-in user.
const ActionHistorySync = () => {
  const { user } = useAuth();
  useEffect(() => { actionHistoryUser(user?.id ?? null); }, [user?.id]);
  return null;
};

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  if (!user) return <Navigate to="/auth" replace />;
  return <PageAvailabilityGate><AppLayout>{children}</AppLayout></PageAvailabilityGate>;
};

const PageAvailabilityGate = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  const { loading, isEnabled } = usePageAccess();
  const page = pageForPath(pathname);
  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>;
  if (page && !isEnabled(page)) return <Navigate to="/" replace />;
  return children;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <PageAccessProvider>
        <ActionHistorySync />
        <LedgerFlagsSync />
        <AppLock>
        <WelcomeSplash />
          <CurrencyProvider>
          <MonthYearProvider>
            <CurrentValueProvider>
            <InvestmentPrefsProvider>
            <BetaFeaturesProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <Routes>
                <Route path="/auth" element={<Auth />} />
                <Route path="/auth/forgot" element={<ForgotPassword />} />
                <Route path="/auth/reset" element={<ResetPassword />} />
                <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/budget" element={<ProtectedRoute><SalaryBudgetPage /></ProtectedRoute>} />
                <Route path="/budget/new" element={<ProtectedRoute><BudgetEntryForm /></ProtectedRoute>} />
                <Route path="/budget/:id" element={<ProtectedRoute><BudgetEntryForm /></ProtectedRoute>} />
                <Route path="/menu" element={<ProtectedRoute><MenuPage /></ProtectedRoute>} />
                <Route path="/menu/pages" element={<ProtectedRoute><PageSettingsPage /></ProtectedRoute>} />
                <Route path="/menu/beta" element={<ProtectedRoute><BetaFeaturesPage /></ProtectedRoute>} />
                <Route path="/menu/undo" element={<ProtectedRoute><UndoHistory /></ProtectedRoute>} />
                <Route path="/trips" element={<ProtectedRoute><TripsPage /></ProtectedRoute>} />
                <Route path="/trips/:id" element={<ProtectedRoute><TripPage /></ProtectedRoute>} />
                <Route path="/menu/appearance" element={<ProtectedRoute><AppearancePage /></ProtectedRoute>} />
                <Route path="/savings/this-month" element={<ProtectedRoute><SavingsThisMonth /></ProtectedRoute>} />
                <Route path="/savings/all-time" element={<ProtectedRoute><SavingsAllTime /></ProtectedRoute>} />
                <Route path="/transactions" element={<ProtectedRoute><TransactionsPage /></ProtectedRoute>} />
                <Route path="/transactions/new" element={<ProtectedRoute><TransactionFormPage /></ProtectedRoute>} />
                <Route path="/transactions/scan" element={<ProtectedRoute><ScanReceiptPage /></ProtectedRoute>} />
                <Route path="/transactions/:id" element={<ProtectedRoute><TransactionDetailPage /></ProtectedRoute>} />
                <Route path="/transactions/:id/edit" element={<ProtectedRoute><TransactionFormPage /></ProtectedRoute>} />
                <Route path="/incoming" element={<ProtectedRoute><IncomingPage /></ProtectedRoute>} />
                <Route path="/outgoing" element={<ProtectedRoute><OutgoingPage /></ProtectedRoute>} />
                <Route path="/incoming/ledger/:id" element={<ProtectedRoute><LedgerPage side="in" /></ProtectedRoute>} />
                <Route path="/outgoing/ledger/:id" element={<ProtectedRoute><LedgerPage side="out" /></ProtectedRoute>} />
                <Route path="/incoming/ledger/:lid/entry/:eid" element={<ProtectedRoute><LedgerEntryPage side="in" /></ProtectedRoute>} />
                <Route path="/outgoing/ledger/:lid/entry/:eid" element={<ProtectedRoute><LedgerEntryPage side="out" /></ProtectedRoute>} />
                <Route path="/savings" element={<ProtectedRoute><SavingsPage /></ProtectedRoute>} />
                <Route path="/portfolio" element={<ProtectedRoute><Portfolio /></ProtectedRoute>} />
                <Route path="/net-worth" element={<ProtectedRoute><NetWorth /></ProtectedRoute>} />
                <Route path="/calculators" element={<ProtectedRoute><Calculators /></ProtectedRoute>} />
                <Route path="/splits" element={<ProtectedRoute><Splits /></ProtectedRoute>} />
                <Route path="/splits/trip/:id" element={<ProtectedRoute><TripPage /></ProtectedRoute>} />
                <Route path="/friends" element={<ProtectedRoute><Friends /></ProtectedRoute>} />
                <Route path="/big-spendings" element={<ProtectedRoute><BigSpendings /></ProtectedRoute>} />

                <Route path="/investments" element={<ProtectedRoute><Investments /></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                <Route path="/founder" element={<ProtectedRoute><Founder /></ProtectedRoute>} />
                <Route path="/big-spendings/categories" element={<ProtectedRoute><BigSpendingCategoriesPage /></ProtectedRoute>} />
                <Route path="/big-spendings/entry/:id" element={<ProtectedRoute><BigSpendingEntry /></ProtectedRoute>} />
                <Route path="/share-receive" element={<ProtectedRoute><ShareReceive /></ProtectedRoute>} />
                <Route path="/share-setup" element={<ProtectedRoute><ShareSetup /></ProtectedRoute>} />
                <Route path="/transactions/inbox" element={<ProtectedRoute><UnsettledInbox /></ProtectedRoute>} />
                <Route path="/friends/activity" element={<ProtectedRoute><FriendsActivity /></ProtectedRoute>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </TooltipProvider>
            </BetaFeaturesProvider>
            </InvestmentPrefsProvider>
            </CurrentValueProvider>
          </MonthYearProvider>
        </CurrencyProvider>
        </AppLock>
        </PageAccessProvider>
      </AuthProvider>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
