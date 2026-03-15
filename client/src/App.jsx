import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Scadenziario from './pages/Scadenziario';
import Forecast from './pages/Forecast';
import Categorie from './pages/Categorie';
import Scenari from './pages/Scenari';
import Report from './pages/Report';
import Impostazioni from './pages/Impostazioni';
import Pagamenti from './pages/Pagamenti';
import PosizioneCassa from './pages/PosizioneCassa';
import Partitario from './pages/Partitario';

const App = () => {
  return (
    <Router>
      <div className="flex min-h-screen bg-beige font-sans text-charcoal">
        <Sidebar />
        <main className="flex-1 ml-64">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/cassa" element={<PosizioneCassa />} />
            <Route path="/forecast" element={<Forecast />} />
            <Route path="/scadenziario" element={<Scadenziario />} />
            <Route path="/partitario" element={<Partitario />} />
            <Route path="/pagamenti" element={<Pagamenti />} />
            <Route path="/categorie" element={<Categorie />} />
            <Route path="/scenari" element={<Scenari />} />
            <Route path="/report" element={<Report />} />
            <Route path="/impostazioni" element={<Impostazioni />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
};

export default App;
