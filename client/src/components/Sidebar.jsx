import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Wallet, 
  TrendingUp, 
  Clock, 
  CreditCard, 
  Tags, 
  GitBranch, 
  FileText, 
  Settings 
} from 'lucide-react';

const menuItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/cassa', label: 'Posizione Cassa', icon: Wallet },
  { path: '/forecast', label: 'Forecast', icon: TrendingUp },
  { path: '/scadenziario', label: 'Scadenziario', icon: Clock },
  { path: '/pagamenti', label: 'Pagamenti', icon: CreditCard },
  { path: '/categorie', label: 'Categorie', icon: Tags },
  { path: '/scenari', label: 'Scenari', icon: GitBranch },
  { path: '/report', label: 'Report', icon: FileText },
  { path: '/impostazioni', label: 'Impostazioni', icon: Settings },
];

const Sidebar = () => {
  return (
    <aside className="w-64 bg-white border-r border-gray-200 h-screen flex flex-col fixed left-0 top-0">
      <div className="p-6 border-b border-gray-100">
        <h1 className="font-serif text-2xl font-bold text-olive">CasaFolino<br/><span className="text-lg font-sans font-normal text-charcoal/70">Treasury</span></h1>
      </div>
      
      <nav className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1 px-3">
          {menuItems.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded transition-colors ${
                    isActive
                      ? 'bg-olive/10 text-olive font-medium'
                      : 'text-charcoal hover:bg-gray-50'
                  }`
                }
              >
                <item.icon size={20} className="shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      
      <div className="p-4 border-t border-gray-100 text-xs text-charcoal/50 text-center">
        v1.0.0
      </div>
    </aside>
  );
};

export default Sidebar;
