import { supabase } from '../../supabaseClient';
import { createContext, useContext, useState, ReactNode } from 'react';

export type UserRole = 'niño' | 'tutor' | 'admin' | null;

interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string, role: UserRole) => Promise<void>;
  register: (name: string, email: string, password: string, role: UserRole) => Promise<void>;
  registerNino: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem('letrasaurio_user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const sendAdminNotification = async (newName: string, newEmail: string, role: string) => {
    try {
      await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: import.meta.env.VITE_EMAILJS_SERVICE_ID,
          template_id: import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
          user_id: import.meta.env.VITE_EMAILJS_PUBLIC_KEY,
          template_params: {
            role: role,
            newName: newName,
            newEmail: newEmail
          }
        })
      });
    } catch (e) {
      console.error("No se pudo enviar la notificación de admin con EmailJS", e);
    }
  };

  const sendWelcomeNotification = async (newName: string, newEmail: string, role: string) => {
    try {
      await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: import.meta.env.VITE_EMAILJS_SERVICE_ID,
          template_id: import.meta.env.VITE_EMAILJS_WELCOME_TEMPLATE_ID,
          user_id: import.meta.env.VITE_EMAILJS_PUBLIC_KEY,
          template_params: {
            role: role,
            newName: newName,
            newEmail: newEmail
          }
        })
      });
    } catch (e) {
      console.error("No se pudo enviar la notificación de bienvenida con EmailJS", e);
    }
  };

  // Función para traducir errores de Supabase al español
  const translateError = (error: any) => {
    if (!error) return "Ocurrió un error inesperado.";
    const msg = error.message || error;
    if (msg.includes("Invalid login credentials")) return "Correo o contraseña incorrectos.";
    if (msg.includes("User already registered")) return "Este correo ya está registrado.";
    if (msg.includes("Password should be at least 6 characters")) return "La contraseña debe tener al menos 6 caracteres.";
    if (msg.includes("Email not confirmed")) return "Debes confirmar tu correo electrónico antes de entrar.";
    if (msg.includes("User not found")) return "No se encontró una cuenta con este correo.";
    if (msg.toLowerCase().includes("rate limit exceeded") || msg.toLowerCase().includes("too many requests")) return "Has intentado registrarte demasiadas veces seguidas. Por favor, espera un momento y vuelve a intentarlo.";
    return msg;
  };

  const register = async (name: string, email: string, password: string, role: UserRole) => {
    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name, role } },
    });

    if (authError) throw new Error(translateError(authError));
    if (!data.user) throw new Error('No se pudo crear el usuario');

    const { error: dbError } = await supabase
      .from('perfiles')
      .insert([{
        id: data.user.id,
        nombre_completo: name,
        tipo_usuario: role,
      }]);

    if (dbError) throw new Error(translateError(dbError));

    const newUser: User = {
      id: data.user.id,
      name,
      email,
      role: role || 'niño',
    };
    setUser(newUser);
    localStorage.setItem('letrasaurio_user', JSON.stringify(newUser));

    // Enviar notificaciones sin bloquear el flujo
    sendAdminNotification(name, email, role || 'tutor');
    sendWelcomeNotification(name, email, role || 'tutor');
  };

  // Función especial para que el tutor registre un niño
  const registerNino = async (name: string, email: string, password: string) => {
    console.log('Rol del usuario:', user?.role);
    if (!user || user.role !== 'tutor') throw new Error('Solo los tutores pueden registrar niños');

    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });

    if (authError) throw new Error(translateError(authError));
    if (!data.user) throw new Error('No se pudo crear el niño');

    const { error: dbError } = await supabase
      .from('perfiles')
      .insert([{
        id: data.user.id,
        nombre_completo: name,
        tipo_usuario: 'niño',
        tutor_id: user.id,
      }]);

    if (dbError) throw new Error(translateError(dbError));

    // Enviar notificaciones sin bloquear el flujo
    sendAdminNotification(name, email, 'niño');
    sendWelcomeNotification(name, email, 'niño');
  };

  const login = async (email: string, password: string, _role: UserRole) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) throw new Error(translateError(error));
    if (!data.user) throw new Error('No se encontró el usuario');

    const { data: perfil } = await supabase
      .from('perfiles')
      .select('nombre_completo, tipo_usuario, bloqueado')
      .eq('id', data.user.id)
      .single();

    if (perfil?.bloqueado) {
      await supabase.auth.signOut();
      throw new Error('Esta cuenta ha sido bloqueada por el administrador.');
    }

    const loggedUser: User = {
      id: data.user.id,
      name: perfil?.nombre_completo || data.user.email?.split('@')[0] || 'Usuario',
      email: data.user.email || '',
      role: (perfil?.tipo_usuario || 'niño') as UserRole,
    };
    setUser(loggedUser);
    localStorage.setItem('letrasaurio_user', JSON.stringify(loggedUser));
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    localStorage.removeItem('letrasaurio_user');
  };

  return (
    <AuthContext.Provider value={{
      user, login, register, registerNino, logout,
      isAuthenticated: !!user,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}