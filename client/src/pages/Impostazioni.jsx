import React, { useState, useEffect } from 'react';
import { RefreshCw, Play, CheckCircle2, XCircle, Clock } from 'lucide-react';

const Impostazioni = () => {
  const [config, setConfig] = useState({
    url: 'https://b2b.casafolino.com',
    db: 'casafolino',
    user: 'admin',
    apiKey: ''
  });

  const [testStatus, setTestStatus] = useState(null); // 'success', 'error', 'loading', null
  const [testMessage, setTestMessage] = useState('');
  
  const [syncStatus, setSyncStatus] = useState(null); // 'syncing', 'success', 'error'
  const [syncMessage, setSyncMessage] = useState('');
  const [syncData, setSyncData] = useState(null);

  const fetchStatus = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/sync/status');
      const data = await response.json();
      setSyncData(data);
    } catch (error) {
      console.error('Failed to fetch sync status', error);
    }
  };

  useEffect(() => {
    fetchStatus();
    // Poll status occasionally
    const interval = setInterval(fetchStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setConfig(prev => ({ ...prev, [name]: value }));
  };

  const handleTestConnection = async (e) => {
    if (e) e.preventDefault();
    setTestStatus('loading');
    setTestMessage('Test connessione in corso...');

    try {
      const response = await fetch('http://localhost:3001/api/sync/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      const data = await response.json();
      
      if (data.success) {
        setTestStatus('success');
        setTestMessage(data.message);
      } else {
        setTestStatus('error');
        setTestMessage(data.message);
      }
    } catch (error) {
      setTestStatus('error');
      setTestMessage('Errore di rete: impossibile raggiungere il server.');
    }
  };

  const handleRunSync = async () => {
    setSyncStatus('syncing');
    setSyncMessage('Sincronizzazione in corso (potrebbe volerci qualche minuto)...');
    
    try {
      const response = await fetch('http://localhost:3001/api/sync/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      
      if (data.success || data.totalImported !== undefined) {
        setSyncStatus('success');
        setSyncMessage(`Sincronizzazione completata! ${data.totalImported} importati, ${data.totalUpdated} aggiornati.`);
        fetchStatus();
      } else if (data.status === 'already_running') {
        setSyncStatus('syncing');
        setSyncMessage('Una sincronizzazione è già in corso in background.');
      } else {
        setSyncStatus('error');
        setSyncMessage('Errore durante la sincronizzazione: ' + (data.errors ? data.errors.join(', ') : 'Errore Sconosciuto'));
      }
    } catch (error) {
      setSyncStatus('error');
      setSyncMessage('Errore di rete: impossibile avviare la sincronizzazione.');
    }
  };

  return (
    <div className="p-8 pb-20 max-w-5xl mx-auto">
      <h1 className="text-3xl font-serif text-olive mb-2">Impostazioni Sistema</h1>
      <p className="text-charcoal/70 mb-8">Configura i parametri dell'applicazione e l'integrazione ERP.</p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Odoo Configuration Panel */}
        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-4 mb-6">
            <h2 className="text-xl font-medium text-charcoal flex-1">Integrazione Odoo 18</h2>
            {testStatus === 'success' && <div className="text-xs bg-semantic-green/10 text-semantic-green px-2 py-1 rounded font-medium flex items-center"><CheckCircle2 size={14} className="mr-1"/> Connesso</div>}
            {testStatus === 'error' && <div className="text-xs bg-semantic-red/10 text-semantic-red px-2 py-1 rounded font-medium flex items-center"><XCircle size={14} className="mr-1"/> Errore</div>}
          </div>

          <form onSubmit={handleTestConnection} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-charcoal/70 mb-1">Odoo URL</label>
              <input 
                type="url" 
                name="url" 
                value={config.url} 
                onChange={handleInputChange}
                className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-olive/50 focus:border-olive"
                placeholder="https://odoo.example.com"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-charcoal/70 mb-1">Database</label>
                <input 
                  type="text" 
                  name="db" 
                  value={config.db} 
                  onChange={handleInputChange}
                  className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-olive/50 focus:border-olive"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-charcoal/70 mb-1">Username</label>
                <input 
                  type="text" 
                  name="user" 
                  value={config.user} 
                  onChange={handleInputChange}
                  className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-olive/50 focus:border-olive"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-charcoal/70 mb-1">API Key / Password</label>
              <input 
                type="password" 
                name="apiKey" 
                value={config.apiKey} 
                onChange={handleInputChange}
                className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-olive/50 focus:border-olive"
                placeholder="Odoo API Key o Password (solo uso interno)"
              />
              <p className="text-xs text-charcoal/50 mt-1">Nel codice in produzione questa viene sempre letta da .env locale</p>
            </div>
            
            <div className="pt-2">
              <button 
                type="submit" 
                disabled={testStatus === 'loading'}
                className="w-full flex items-center justify-center gap-2 bg-charcoal hover:bg-black text-white px-4 py-2 rounded transition-colors text-sm font-medium disabled:opacity-70"
              >
                {testStatus === 'loading' ? <RefreshCw size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                Testa Connessione ERP
              </button>
            </div>
            
            {testMessage && (
              <div className={`mt-4 p-3 rounded text-sm ${testStatus === 'success' ? 'bg-semantic-green/10 text-semantic-green border border-semantic-green/20' : 'bg-semantic-red/10 text-semantic-red border border-semantic-red/20'}`}>
                {testMessage}
              </div>
            )}
          </form>
        </div>

        {/* Sync Status Panel */}
        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100 flex flex-col">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-4 mb-6">
            <h2 className="text-xl font-medium text-charcoal flex-1">Stato Sincronizzazione</h2>
            {syncData?.scheduler?.isRunning ? (
              <div className="text-xs bg-olive/10 text-olive px-2 py-1 rounded font-medium flex items-center">
                <Clock size={14} className="mr-1"/> Scheduler Attivo
              </div>
            ) : null}
          </div>

          <div className="mb-6 space-y-4">
            <div className="bg-beige/50 rounded p-4 border border-gray-100 flex items-start gap-3">
              <Clock className="text-olive mt-0.5 shrink-0" size={18} />
              <div>
                <p className="text-sm font-medium text-charcoal">Ultimo Aggiornamento</p>
                <p className="text-xs text-charcoal/60 mt-0.5">
                  {syncData?.lastSyncDate ? new Date(syncData.lastSyncDate + 'Z').toLocaleString('it-IT') : 'Nessuna sincronizzazione completata.'}
                </p>
              </div>
            </div>
            
            {syncData?.recentLogs && syncData.recentLogs.length > 0 && (
              <div>
                <p className="text-sm font-medium text-charcoal mb-2">Ultimi Log di Sistema</p>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                  {syncData.recentLogs.map((log) => (
                    <div key={log.id} className="text-xs bg-gray-50 p-2 rounded border border-gray-100 flex justify-between">
                      <span className="font-medium text-olive shrink-0">{log.model}</span>
                      <span className="text-charcoal/60 mx-2 truncate">{log.timestamp}</span>
                      <span className="shrink-0">
                        {log.errors ? <span className="text-semantic-red">Errori rilevati</span> : `+${log.records_imported} ~${log.records_updated}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-auto">
            <button 
              onClick={handleRunSync}
              disabled={syncStatus === 'syncing' || syncData?.scheduler?.isSyncingNow}
              className="w-full flex items-center justify-center gap-2 bg-olive hover:bg-[#4b5941] text-white px-4 py-2.5 rounded transition-colors text-sm font-medium shadow-sm disabled:opacity-70"
            >
              {(syncStatus === 'syncing' || syncData?.scheduler?.isSyncingNow) ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <Play size={16} />
              )}
              Forza Sincronizzazione Ora
            </button>
            
            {syncMessage && (
              <div className={`mt-3 p-3 rounded text-sm ${
                syncStatus === 'syncing' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                syncStatus === 'success' ? 'bg-semantic-green/10 text-semantic-green border border-semantic-green/20' : 
                'bg-semantic-red/10 text-semantic-red border border-semantic-red/20'
              }`}>
                {syncMessage}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Impostazioni;
