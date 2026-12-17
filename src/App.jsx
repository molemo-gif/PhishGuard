import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider.jsx";
import { FullPageSpinner, RedirectIfAuthed, RequireAdmin, RequireAuth } from "./auth/guards.jsx";
import LoginPage from "./pages/auth/LoginPage.jsx";
import SignupPage from "./pages/auth/SignupPage.jsx";
import MfaChallengePage from "./pages/auth/MfaChallengePage.jsx";
import { AuthCallbackPage, ForgotPasswordPage, ResetPasswordPage } from "./pages/auth/RecoveryPages.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

// Code-split: visitors to the marketing site never download the app, and vice versa.
const MarketingLayout = lazy(() => import("./marketing/Layout.jsx").then(async (m) => {
  await Promise.all([import("./styles/marketing.css"), import("./styles/marketing-pages.css")]);
  return m;
}));
const marketing = (name) => lazy(() => import("./marketing/pages.jsx").then((m) => ({ default: m[name] })));
const legal = (name) => lazy(() => import("./marketing/LegalPages.jsx").then((m) => ({ default: m[name] })));
const HomePage = marketing("HomePage");
const FeaturesPage = marketing("FeaturesPage");
const HowItWorksPage = marketing("HowItWorksPage");
const PricingPage = marketing("PricingPage");
const AboutPage = marketing("AboutPage");
const ContactPage = lazy(() => import("./marketing/ContactPage.jsx"));
const PrivacyPage = legal("PrivacyPage");
const TermsPage = legal("TermsPage");

const AppShell = lazy(() => import("./components/layout/AppShell.jsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const ScanPage = lazy(() => import("./pages/ScanPage.jsx"));
const HistoryPage = lazy(() => import("./pages/HistoryPage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const BillingPage = lazy(() => import("./pages/BillingPage.jsx"));
const AdminTestingPage = lazy(() => import("./pages/AdminTestingPage.jsx"));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<FullPageSpinner />}>
          <Routes>
            {/* Public marketing site */}
            <Route element={<MarketingLayout />}>
              <Route index element={<HomePage />} />
              <Route path="features" element={<FeaturesPage />} />
              <Route path="how-it-works" element={<HowItWorksPage />} />
              <Route path="pricing" element={<PricingPage />} />
              <Route path="about" element={<AboutPage />} />
              <Route path="contact" element={<ContactPage />} />
              <Route path="privacy" element={<PrivacyPage />} />
              <Route path="terms" element={<TermsPage />} />
            </Route>

            {/* Authentication */}
            <Route element={<RedirectIfAuthed />}>
              <Route path="login" element={<LoginPage />} />
              <Route path="signup" element={<SignupPage />} />
              <Route path="forgot-password" element={<ForgotPasswordPage />} />
            </Route>
            <Route path="login/mfa" element={<MfaChallengePage />} />
            <Route path="auth/callback" element={<AuthCallbackPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            <Route path="register" element={<Navigate to="/signup" replace />} />

            {/* Private application (sign-in required) */}
            <Route path="app" element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="scanner" element={<ScanPage />} />
                <Route path="history" element={<HistoryPage />} />
                <Route path="billing" element={<BillingPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="admin/benchmark" element={<RequireAdmin><AdminTestingPage /></RequireAdmin>} />
              </Route>
            </Route>

            {/* Old bookmarks from the previous app */}
            <Route path="history" element={<Navigate to="/app/history" replace />} />
            <Route path="settings" element={<Navigate to="/app/settings" replace />} />
            <Route path="scan" element={<Navigate to="/app/scanner" replace />} />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
