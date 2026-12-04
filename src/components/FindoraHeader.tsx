import React from 'react';
import { AppRole, CustomerView, AdminView, GlassThemeMode } from '../types';
import {
  Search,
  Grid,
  Bookmark,
  MessageSquare,
  BarChart3,
  Database,
  Sliders,
  FileCheck2,
  Sun,
  Moon,
  ShieldCheck,
  User
} from 'lucide-react';
import { FindoraLogo } from './FindoraLogo';

interface FindoraHeaderProps {
  role: AppRole;
  onRoleChange: (role: AppRole) => void;
  customerView: CustomerView;
  onCustomerViewChange: (view: CustomerView) => void;
  adminView: AdminView;
  onAdminViewChange: (view: AdminView) => void;
  themeMode: GlassThemeMode;
  onToggleThemeMode: () => void;
  savedCount: number;
}

export const FindoraHeader: React.FC<FindoraHeaderProps> = ({
  role,
  onRoleChange,
  customerView,
  onCustomerViewChange,
  adminView,
  onAdminViewChange,
  themeMode,
  onToggleThemeMode,
  savedCount,
}) => {
  const isLuminous = themeMode === 'luminous';

  const customerNav: { id: CustomerView; label: string; icon: React.ElementType }[] = [
    { id: 'discover', label: 'Semantic Discovery', icon: Search },
    { id: 'catalog', label: 'Catalog Index', icon: Grid },
    { id: 'saved', label: `Saved Items (${savedCount})`, icon: Bookmark },
    { id: 'chat', label: 'AI Concierge', icon: MessageSquare },
  ];

  const adminNav: { id: AdminView; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Analytics Console', icon: BarChart3 },
    { id: 'knowledge', label: 'Knowledge Base', icon: Database },
    { id: 'rules', label: 'Model Tuning', icon: Sliders },
    { id: 'audit', label: 'Query Audit Log', icon: FileCheck2 },
  ];

  return (
    <div className="sticky top-[max(0.625rem,env(safe-area-inset-top,0px))] z-20 px-3 sm:px-6 lg:px-8 pointer-events-none">
      <header
        className={`pointer-events-auto max-w-7xl mx-auto rounded-2xl transition-all duration-300 ${
          isLuminous
            ? 'findora-glass text-[#31372B]'
            : 'findora-glass-dark text-[#FAF7EE]'
        }`}
      >
        <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Distinctive Brand Logo with AI Discovery Emblem & Wordmark */}
          <div className="flex items-center shrink-0">
            <FindoraLogo variant="fullWordmark" size="md" inverted={!isLuminous} />
          </div>

          {/* Zone 2: Navigation Links (1-2 word labels, single line) */}
          <nav className="hidden md:flex items-center gap-1">
            {role === 'customer'
              ? customerNav.map((item) => {
                  const Icon = item.icon;
                  const isActive = customerView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onCustomerViewChange(item.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? isLuminous
                            ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                            : 'bg-[#F95C4B] text-[#FAF7EE] shadow-xs'
                          : isLuminous
                          ? 'text-[#31372B]/75 hover:text-[#31372B] hover:bg-[#31372B]/6'
                          : 'text-[#FAF7EE]/75 hover:text-[#FAF7EE] hover:bg-[#FAF7EE]/8'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })
              : adminNav.map((item) => {
                  const Icon = item.icon;
                  const isActive = adminView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onAdminViewChange(item.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? isLuminous
                            ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                            : 'bg-[#F95C4B] text-[#FAF7EE] shadow-xs'
                          : isLuminous
                          ? 'text-[#31372B]/75 hover:text-[#31372B] hover:bg-[#31372B]/6'
                          : 'text-[#FAF7EE]/75 hover:text-[#FAF7EE] hover:bg-[#FAF7EE]/8'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
          </nav>

          {/* Zone 3: 1 Primary Action + Role Switcher */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Theme Mode Toggle (Luminous vs Deep Olive Glass) */}
            <button
              onClick={onToggleThemeMode}
              title={isLuminous ? 'Switch to Deep Olive Glass' : 'Switch to Luminous Glass'}
              className={`p-2 rounded-xl text-xs transition-colors cursor-pointer ${
                isLuminous
                  ? 'bg-[#FAF7EE]/45 hover:bg-[#E8DEC8]/55 text-[#31372B]'
                  : 'bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 text-[#FAF7EE]'
              }`}
            >
              {isLuminous ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Role Switcher Glass Capsule */}
            <div
              className={`flex items-center p-1 rounded-xl ${
                isLuminous
                  ? 'bg-[#FAF7EE]/42 backdrop-blur-xl'
                  : 'bg-[#22261E]/58 backdrop-blur-xl'
              }`}
            >
              <button
                onClick={() => onRoleChange('customer')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  role === 'customer'
                    ? isLuminous
                      ? 'bg-[#31372B] text-[#FAF7EE] shadow-xs'
                      : 'bg-[#FAF7EE] text-[#31372B] shadow-xs'
                    : isLuminous
                    ? 'text-[#31372B]/70 hover:text-[#31372B]'
                    : 'text-[#FAF7EE]/70 hover:text-[#FAF7EE]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Customer</span>
              </button>

              <button
                onClick={() => onRoleChange('admin')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  role === 'admin'
                    ? isLuminous
                      ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-xs'
                      : 'bg-[#F95C4B] text-[#FAF7EE] shadow-xs'
                    : isLuminous
                    ? 'text-[#31372B]/70 hover:text-[#31372B]'
                    : 'text-[#FAF7EE]/70 hover:text-[#FAF7EE]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile nav drawer row */}
        <div
          className={`flex md:hidden items-center justify-around px-2 py-1.5 rounded-b-2xl overflow-x-auto ${
            isLuminous ? 'bg-[#FAF7EE]/38' : 'bg-[#22261E]/55'
          }`}
        >
          {role === 'customer'
            ? customerNav.map((item) => {
                const Icon = item.icon;
                const isActive = customerView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onCustomerViewChange(item.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
                      isActive
                        ? isLuminous
                          ? 'bg-[#31372B]/10 text-[#31372B]'
                          : 'bg-[#F95C4B]/20 text-[#FAF7EE]'
                        : isLuminous
                        ? 'text-[#31372B]/65'
                        : 'text-[#FAF7EE]/65'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })
            : adminNav.map((item) => {
                const Icon = item.icon;
                const isActive = adminView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onAdminViewChange(item.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap ${
                      isActive
                        ? isLuminous
                          ? 'bg-[#31372B]/10 text-[#31372B]'
                          : 'bg-[#F95C4B]/20 text-[#FAF7EE]'
                        : isLuminous
                        ? 'text-[#31372B]/65'
                        : 'text-[#FAF7EE]/65'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
        </div>
      </header>
    </div>
  );
};
