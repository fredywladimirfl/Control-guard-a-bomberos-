import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { CalendarDays, ShieldAlert, Users, Clock, ArrowRight } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export const LoginScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Cuartel de Guardia
          </span>
          <span className="text-sm text-slate-500 whitespace-nowrap shrink-0">
            Gestión de Compañía
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium text-red-600">
            Comando de Compañía · Planificación Operativa
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Organiza la guardia mensual de tus voluntarios sin vacíos ni sobrecargas
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
            Diseñado para el capitán de compañía: administra la dotación diurna y nocturna de
            todo el mes, verifica la cobertura obligatoria de maquinistas y mandos, y distribuye
            las guardias de manera equitativa respetando permisos y descansos.
          </p>

          <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-slate-200">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <CalendarDays className="w-4 h-4 text-red-600 shrink-0" />
                <span>Turnos 12 horas</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Bloques diurnos y nocturnos con estado de cobertura y consignas diarias.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Users className="w-4 h-4 text-red-600 shrink-0" />
                <span>Control de especialidades</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Valida automáticamente maquinistas habilitados y oficiales a cargo por turno.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Clock className="w-4 h-4 text-red-600 shrink-0" />
                <span>Descanso y equidad</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Evita turnos consecutivos sin descanso y respeta ausencias aprobadas.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h2 className="font-display text-xl font-semibold text-slate-900 pt-2">
                Acceso del Capitán
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Ingresa con tu cuenta de Google para abrir el libro de guardia de tu cuartel y
                sincronizar el rol mensual en la nube.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{loading ? 'Conectando...' : 'Ingresar con Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-xs text-slate-500 leading-relaxed">
              Los datos de tu dotación, turnos y permisos quedan resguardados exclusivamente para tu
              sesión de oficial responsable.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
