import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Boundary, Loading } from './pages/Loading'

const Home = lazy(() => import('./pages/Home').then(({ Home }) => ({ default: Home })))
const Kukulcan = lazy(() => import('./pages/Kukulcan'))

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/">
          <Route element={
            <Boundary>
              <Suspense fallback={<Loading />}>
                <Home />
              </Suspense>
            </Boundary>
          }>
            <Route index element={null} />
            <Route path="map" element={null} />
            <Route path="game" element={null} />
            <Route path="tokenomics" element={null} />
            <Route path="collections" element={null} />
            <Route path="mint" element={null} />
            <Route path="mezcal" element={null} />
          </Route>
          <Route
            path="jugar/kukulcan"
            element={
              <Suspense fallback={<div role="status">Loading the temple…</div>}>
                <Kukulcan />
              </Suspense>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
