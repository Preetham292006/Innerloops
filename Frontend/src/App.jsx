import { HashRouter as BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import HomePage from './pages/HomePage'
import DeepDivePage from './pages/DeepDivePage'
import IntrospectionPage from './pages/IntrospectionPage'
import PlaceholderPage from './pages/PlaceholderPage'

export default function App() {
  return (
    <BrowserRouter>
      <div className="bg-surface text-on-surface min-h-screen flex flex-col font-body">
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/deep-dive" element={<DeepDivePage />} />
          <Route path="/introspection" element={<IntrospectionPage />} />
          <Route path="/currents" element={<PlaceholderPage title="Currents" />} />
          <Route path="/archives" element={<PlaceholderPage title="Archives" />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
