import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AppProvider } from "./store";
import { Layout } from "./components/Layout";
import AttackLab from "./pages/AttackLab";

const Approvals = lazy(() => import("./pages/Approvals"));
const Runs = lazy(() => import("./pages/Runs"));
const RunDetail = lazy(() => import("./pages/RunDetail"));
const Audit = lazy(() => import("./pages/Audit"));
const Evals = lazy(() => import("./pages/Evals"));
const Policy = lazy(() => import("./pages/Policy"));
const Vault = lazy(() => import("./pages/Vault"));
const Integrate = lazy(() => import("./pages/Integrate"));

function NotFound() {
  return (
    <div className="py-24 text-center">
      <div className="font-mono text-sm text-faint">404</div>
      <h1 className="mt-2 text-2xl font-semibold">Nothing here</h1>
      <Link to="/" className="mt-4 inline-block text-brand hover:underline">
        Back to the Attack Lab
      </Link>
    </div>
  );
}

const fallback = <div className="py-20 text-center text-sm text-faint">Loading…</div>;

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<AttackLab />} />
            <Route path="approvals" element={<Suspense fallback={fallback}><Approvals /></Suspense>} />
            <Route path="runs" element={<Suspense fallback={fallback}><Runs /></Suspense>} />
            <Route path="runs/:id" element={<Suspense fallback={fallback}><RunDetail /></Suspense>} />
            <Route path="audit" element={<Suspense fallback={fallback}><Audit /></Suspense>} />
            <Route path="audit/:runId" element={<Suspense fallback={fallback}><Audit /></Suspense>} />
            <Route path="evals" element={<Suspense fallback={fallback}><Evals /></Suspense>} />
            <Route path="policy" element={<Suspense fallback={fallback}><Policy /></Suspense>} />
            <Route path="vault" element={<Suspense fallback={fallback}><Vault /></Suspense>} />
            <Route path="integrate" element={<Suspense fallback={fallback}><Integrate /></Suspense>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AppProvider>
    </BrowserRouter>
  );
}
