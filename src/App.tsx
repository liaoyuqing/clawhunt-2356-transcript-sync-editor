import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { TranscriptPage } from './pages/TranscriptPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/workbench/ip/projects/p-1001/transcript" replace />} />
        <Route path="/workbench/ip/projects/:projectId/transcript" element={<TranscriptPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
