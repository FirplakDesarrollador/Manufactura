'use client'

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { MENU_ITEMS, abrirRutaMenu } from './menuItems';
import FavoritosModal from './FavoritosModal';
import { useFavoritos } from '@/lib/favoritos';

interface HeaderProps {
  title: string;
  subtitle: string;
  backUrl?: string; // Mantener propiedad por compatibilidad de tipos
  onBack?: () => void;
  userEmail?: string;
  actionButton?: React.ReactNode;
  showLogout?: boolean;
  onLogout?: () => void;
  compact?: boolean;
}

export default function Header({
  title,
  subtitle,
  backUrl,
  onBack,
  userEmail,
  actionButton,
  showLogout = true,
  onLogout,
  compact = false
}: HeaderProps) {
  const router = useRouter();
  // Estándar FIRPLAK: todas las pantallas usan el estilo compacto (banner de 48 px, logo h-9, sin subtítulo).
  // "compact" solo define la posición: pegajoso (true) o fijo con espaciador (false).
  const estilo = true;
  const [isOpen, setIsOpen] = useState(false);
  const [internalEmail, setInternalEmail] = useState<string | undefined>(undefined);
  const [showUnderConstructionModal, setShowUnderConstructionModal] = useState(false);
  const [constructionModuleName, setConstructionModuleName] = useState('');

  useEffect(() => {
    if (userEmail) {
      setInternalEmail(userEmail);
    } else {
      supabase.auth.getSession()
        .then(({ data }) => {
          if (data?.session?.user?.email) {
            setInternalEmail(data.session.user.email);
          }
        })
        .catch(err => {
          console.warn('Header getSession error:', err);
        });
    }
  }, [userEmail]);

  const handleSignOut = async () => {
    try {
      if (onLogout) {
        onLogout();
      } else {
        await supabase.auth.signOut();
        router.push('/login');
      }
    } catch (err) {
      console.warn('Sign out error:', err);
      router.push('/login');
    }
  };
  
  // Estado para controlar qué acordeones de submenús están abiertos
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    'Favoritos': true,
    'Control de Piso': false,
    'Calidad': false,
    'Sistema de Producción': false,
    'Mantenimiento': false
  });

  const toggleMenu = (menuKey: string) => {
    setExpandedMenus(prev => ({
      ...prev,
      [menuKey]: !prev[menuKey]
    }));
  };

  // Favoritos del usuario (hasta 3): van debajo de Inicio
  const correoSesion = internalEmail || userEmail;
  const { favoritos } = useFavoritos(correoSesion);
  const [favoritosAbierto, setFavoritosAbierto] = useState(false);
  const [pantallaActual, setPantallaActual] = useState<{ path: string; etiqueta: string } | null>(null);
  const abrirEditorFavoritos = () => {
    // La pantalla actual con su pestaña (?tab=...) se puede guardar como favorito
    const path = window.location.pathname + window.location.search;
    const tab = new URLSearchParams(window.location.search).get('tab') || new URLSearchParams(window.location.search).get('vista');
    const nombreTab = tab ? ` · ${tab.replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase())}` : '';
    const titulo = title && title.toLowerCase() !== 'manufactura' ? title : document.title || path;
    setPantallaActual(window.location.pathname === '/home' ? null : { path, etiqueta: `${titulo}${nombreTab}` });
    setIsOpen(false);
    setFavoritosAbierto(true);
  };
  const bloqueFavoritos = (
    <div className="w-full">
      <div className="w-full flex items-stretch rounded-xl hover:bg-white/10 transition-all duration-300 text-slate-200 hover:text-white group">
        <button onClick={abrirEditorFavoritos} title="Elegir favoritos (máx. 3)" className="flex-1 flex items-center gap-4 px-4 py-3 text-left font-medium text-sm cursor-pointer group-hover:text-white">
          <div className="text-amber-300">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.48 3.5a.56.56 0 011.04 0l2.13 5.11a.56.56 0 00.48.35l5.52.44c.5.04.7.66.32.98l-4.2 3.6a.56.56 0 00-.18.56l1.28 5.39a.56.56 0 01-.84.61l-4.73-2.89a.56.56 0 00-.59 0l-4.73 2.89a.56.56 0 01-.84-.61l1.28-5.39a.56.56 0 00-.18-.56l-4.2-3.6a.56.56 0 01.32-.98l5.52-.44a.56.56 0 00.48-.35l2.13-5.11z" />
            </svg>
          </div>
          <span>Favoritos</span>
        </button>
        <button onClick={(e) => { e.stopPropagation(); toggleMenu('Favoritos'); }}
          className="px-4 hover:bg-white/20 rounded-r-xl transition-colors cursor-pointer shrink-0 flex items-center justify-center border-l border-white/5"
          title={expandedMenus['Favoritos'] ? 'Colapsar submenú' : 'Expandir submenú'}>
          <svg className={`w-4 h-4 text-slate-400 group-hover:text-white transition-transform duration-300 ${expandedMenus['Favoritos'] ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
      {expandedMenus['Favoritos'] && (
        <div className="pl-6 border-l border-slate-700/40 ml-6 mt-1 space-y-1 animate-slide-down">
          {favoritos.map(fav => (
            <button key={fav.path} onClick={() => { setIsOpen(false); abrirRutaMenu(fav.path, router, correoSesion); }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg hover:bg-white/5 transition-all duration-300 text-slate-200 hover:text-white font-medium text-xs text-left cursor-pointer">
              <span className="text-amber-300">★</span><span className="truncate">{fav.etiqueta}</span>
            </button>
          ))}
          {favoritos.length === 0 && (
            <button onClick={abrirEditorFavoritos} className="w-full px-3 py-1.5 text-[11px] text-slate-400 hover:text-amber-300 text-left cursor-pointer">
              Sin favoritos · toque "Favoritos" para elegir
            </button>
          )}
        </div>
      )}
    </div>
  );

  // Función para obtener la primera palabra del nombre del usuario a partir de su correo y capitalizarla
  const getFirstName = (email: string) => {
    if (!email) return '';
    const part = email.split('@')[0]; // Toma la parte previa al @ (ej. hector.chinchilla)
    // Correos de cargo (no de persona): se muestra el nombre de quien lo usa hoy
    if (part.toLowerCase() === 'coordinacioncalidad') return 'Estiven';
    const firstName = part.split('.')[0].split('-')[0]; // Toma el primer nombre antes de un punto o guion (ej. hector)
    return firstName.charAt(0).toUpperCase() + firstName.slice(1); // Capitaliza (ej. Hector)
  };

  return (
    <>
      <header className={`z-[100] bg-[#324354] border-b border-[#324354] shadow-md font-sans w-full ${compact ? 'sticky top-0' : 'fixed top-0 left-0 right-0'}`}>
      {/* pl-2: el centro del ≡ queda a 24 px, alineado con la columna de íconos del menú lateral recogido (w-12) */}
      <div className={`w-full pl-2 pr-3 sm:pr-4 flex items-center justify-between relative ${estilo ? 'h-12' : 'h-20'}`}>
        
        {/* Left Side: Navigation Menu Button & Title/Subtitle */}
        <div className={`flex items-center ${estilo ? 'gap-3 sm:gap-4' : 'gap-6'}`}>
          {onBack && (
            <button
              onClick={onBack}
              className={`group flex items-center justify-center text-white hover:text-slate-300 transition-colors cursor-pointer ${estilo ? 'w-8 h-8' : 'w-10 h-10'}`}
              title="Volver"
            >
              <svg className={`${estilo ? 'w-5 h-5' : 'w-6 h-6'} group-hover:-translate-x-0.5 transition-transform`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
          )}
          <button
            onClick={() => setIsOpen(true)}
            className={`group flex items-center justify-center text-white hover:text-slate-300 transition-colors cursor-pointer ${estilo ? 'w-8 h-8' : 'w-10 h-10'}`}
            title="Menú de Navegación"
          >
            <svg className={`${estilo ? 'w-6 h-6' : 'w-8 h-8'} group-hover:scale-110 transition-transform`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div>
            <h1 className={`${estilo ? `text-base sm:text-lg font-light text-white tracking-widest uppercase leading-none` : 'text-xl sm:text-2xl font-display font-light text-white tracking-widest uppercase leading-none mb-1'}`}>
              {title}
            </h1>
            {!estilo && subtitle ? (
              <p className={`${estilo ? 'text-[11px] sm:text-xs text-[#F6F3EE]/70 font-medium tracking-wide leading-none mt-0.5' : 'text-xs sm:text-sm text-[#F6F3EE]/70 font-medium tracking-wide leading-none'}`}>
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>

        {/* Center: Firplak Logo */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none hidden md:block">
          <img 
            src="/logo-firplak-clean.png" 
            alt="Firplak" 
            className={`${estilo ? 'h-9' : 'h-16'} w-auto object-contain`}
          />
        </div>

        {/* Right Side: Welcome User (First Name only) */}
        <div className="flex items-center space-x-6 min-w-0 shrink-0">
          {actionButton && (
            <div className="shrink-0">
              {actionButton}
            </div>
          )}
          
          {(internalEmail || userEmail) && (
            <div className="flex items-center gap-2 cursor-pointer rounded-lg px-2 py-1 -mr-2 hover:bg-white/10 transition-colors"
              onClick={() => router.push('/mi-perfil')} title={`Mi Perfil · ${internalEmail || userEmail}`} role="link">
              <div className="text-right max-w-[200px] lg:max-w-[300px] min-w-0">
                <p className={`${estilo ? `text-sm sm:text-base font-semibold text-white truncate tracking-wide leading-none` : 'text-xl sm:text-2xl font-semibold text-white truncate tracking-wide leading-none'}`} title={internalEmail || userEmail}>
                  {getFirstName(internalEmail || userEmail || '')}
                </p>
              </div>
              {/* Sin botón de cerrar sesión en el banner: se cierra desde el menú lateral */}
            </div>
          )}
        </div>
      </div>

      {/* Drawer Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 cursor-pointer"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Drawer Container (Google Drive Style but Firplak branded) */}
      <div className={`fixed inset-y-0 left-0 w-80 max-w-[85vw] bg-[#1e293b] text-white z-50 shadow-2xl transform transition-transform duration-300 ease-out flex flex-col font-sans ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        
        {/* Drawer Header */}
        <div className="p-6 border-b border-slate-700/60 flex items-center justify-between shrink-0">
          <div className="flex flex-col items-start gap-0">
            {/* Logo de Firplak nuevo (sin eslogan) */}
            <img 
              src="/logo-firplak-clean.png" 
              alt="Firplak" 
              className="h-9 w-auto object-contain -ml-[2px]" 
            />
            <span className="text-[10px] text-slate-400 tracking-[0.25em] uppercase font-bold leading-none ml-[2px]">
              Manufactura
            </span>
          </div>
          <button 
            onClick={() => setIsOpen(false)}
            className="p-1 rounded-lg hover:bg-white/10 transition-colors text-slate-400 hover:text-white cursor-pointer"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Drawer Menu Items */}
        <div className="flex-1 overflow-y-auto py-6 px-4 space-y-2 custom-scrollbar">
          {MENU_ITEMS.map((item, idx) => {
            const hasSubItems = item.subItems && item.subItems.length > 0;
            const isExpanded = expandedMenus[item.label] || false;

            return (
              <React.Fragment key={idx}>
              {idx === 1 && bloqueFavoritos}
              <div className="w-full">
                <div className="w-full flex items-stretch rounded-xl hover:bg-white/10 transition-all duration-300 text-slate-200 hover:text-white group">
                  {/* Zona Izquierda: Clic para Navegar al Módulo */}
                  <button
                    onClick={() => {
                      if ('isUnderConstruction' in item && item.isUnderConstruction) {
                        setConstructionModuleName(item.label);
                        setShowUnderConstructionModal(true);
                        setIsOpen(false);
                      } else {
                        setIsOpen(false);
                        // Solo Talento Humano recibe el correo; Moldes es otra app con su propio ingreso
                        abrirRutaMenu(item.path, router, correoSesion);
                      }
                    }}
                    className="flex-1 flex items-center gap-4 px-4 py-3 text-left font-medium text-sm cursor-pointer group-hover:text-white"
                  >
                    <div className="text-slate-400 group-hover:text-white transition-colors">
                      {item.icon}
                    </div>
                    <span>{item.label}</span>
                  </button>

                  {/* Zona Derecha: Flecha para desplegar submenú */}
                  {hasSubItems && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMenu(item.label);
                      }}
                      className="px-4 hover:bg-white/20 rounded-r-xl transition-colors cursor-pointer shrink-0 flex items-center justify-center border-l border-white/5"
                      title={isExpanded ? "Colapsar submenú" : "Expandir submenú"}
                    >
                      <svg 
                        className={`w-4 h-4 text-slate-400 group-hover:text-white transition-transform duration-300 ${isExpanded ? 'rotate-90' : ''}`} 
                        fill="none" 
                        stroke="currentColor" 
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  )}
                </div>

                {/* Submenu rendering */}
                {hasSubItems && isExpanded && (
                  <div className="pl-6 border-l border-slate-700/40 ml-6 mt-1 space-y-1 animate-slide-down">
                    {item.subItems!.map((sub, sIdx) => (
                      <button
                        key={sIdx}
                        onClick={() => {
                          setIsOpen(false);
                          // Atajos a aplicaciones externas (Power Apps) se abren en otra pestaña
                          if (sub.path.startsWith('http')) window.open(sub.path, '_blank', 'noopener,noreferrer');
                          else router.push(sub.path);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/5 transition-all duration-300 text-slate-300 hover:text-white font-medium text-xs text-left cursor-pointer"
                      >
                        <span>{sub.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              </React.Fragment>
            );
          })}
        </div>

        {/* Drawer Footer (User Info & Logout): igual en todas las pantallas. "showLogout" ya no lo oculta
            (el banner no tiene ícono de salir; el único lugar para cerrar sesión es este menú) */}
        {(
          <div className="p-6 border-t border-slate-700/60 bg-slate-900/40 space-y-4 shrink-0">
            {(internalEmail || userEmail) && (
            <div className="flex flex-col gap-0.5">
              <span className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Sesión Activa</span>
              <span className="text-xs font-semibold text-slate-300 truncate" title={internalEmail || userEmail}>
                {internalEmail || userEmail}
              </span>
            </div>
            )}
            {(
              <button
                onClick={() => {
                  setIsOpen(false);
                  handleSignOut();
                }}
                className="w-full py-2.5 bg-[#7B8E90] hover:bg-[#6c7d7f] text-white rounded-xl transition font-semibold text-xs text-center cursor-pointer shadow-sm hover:shadow-md"
              >
                Cerrar Sesión
              </button>
            )}
          </div>
        )}
      </div>
      <FavoritosModal abierto={favoritosAbierto} onCerrar={() => setFavoritosAbierto(false)} email={correoSesion}
        modoInicial="editar" pantallaActual={pantallaActual} />
      <style jsx>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #475569;
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #64748b;
        }
        .custom-scrollbar {
          scrollbar-width: thin;
          scrollbar-color: #475569 transparent;
        }
      `}</style>
      
      {/* Módulo en Construcción Modal */}
      {showUnderConstructionModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-3xl p-8 max-w-sm w-full mx-4 shadow-2xl text-center space-y-6">
            <div className="w-16 h-16 bg-[#324354]/10 rounded-full flex items-center justify-center mx-auto text-[#324354]">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
              </svg>
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-[#324354]">Módulo en construcción</h3>
              <p className="text-sm text-slate-500">
                Estamos trabajando en el diseño y desarrollo de <strong>{constructionModuleName}</strong>. ¡Próximamente disponible!
              </p>
            </div>
            <button
              onClick={() => setShowUnderConstructionModal(false)}
              className="w-full py-3 bg-[#324354] hover:bg-[#283643] text-white rounded-xl font-semibold transition cursor-pointer text-sm"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </header>
    {!compact && <div className={`h-12 w-full shrink-0`}></div>}
   </>
  );
}
