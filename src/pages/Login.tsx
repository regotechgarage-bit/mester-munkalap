import { Auth } from "@supabase/auth-ui-react";
import { ThemeSupa } from "@supabase/auth-ui-shared";
import { Wrench } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessionContext } from "@/components/SessionContextProvider";
import "./auth.css";

const appearance = {
  theme: ThemeSupa,
  variables: {
    default: {
      colors: {
        brand: "#0f766e",
        brandAccent: "#0b625c",
        inputBackground: "#fbfbf9",
        inputBorder: "#e4e8e2",
        inputText: "#263431",
        inputLabelText: "#58645f",
        defaultButtonBackground: "#0f766e",
        defaultButtonBackgroundHover: "#0b625c",
        defaultButtonText: "#ffffff",
      },
      radii: { borderRadiusButton: "12px", inputBorderRadius: "12px" },
    },
  },
  className: {
    container: "auth-widget",
    button: "auth-button",
    input: "auth-input",
    label: "auth-label",
    anchor: "auth-link",
  },
};

const localization = {
  variables: {
    sign_in: {
      email_label: "E-mail-cím",
      password_label: "Jelszó",
      button_label: "Bejelentkezés",
      link_text: "Már van fiókod? Jelentkezz be",
    },
    sign_up: {
      email_label: "E-mail-cím",
      password_label: "Jelszó",
      button_label: "Fiók létrehozása",
      link_text: "Még nincs fiókod? Regisztrálj",
    },
    forgotten_password: {
      email_label: "E-mail-cím",
      button_label: "Jelszó-visszaállító e-mail küldése",
      link_text: "Elfelejtetted a jelszavad?",
    },
    update_password: {
      password_label: "Új jelszó",
      button_label: "Jelszó mentése",
    },
  },
};

export default function Login() {
  const { authError } = useSessionContext();
  const callbackUrl = new URL("/auth/callback", window.location.origin).href;

  return (
    <main className="auth-shell">
      <div className="auth-decoration auth-decoration-one" />
      <div className="auth-decoration auth-decoration-two" />
      <section className="auth-card">
        <div className="auth-brand">
          <img src="/regotech-logo.jpeg" alt="RegoTech Garage" className="h-14 w-14 rounded-[15px] object-cover" />
          <div><strong>RegoTech <span>Garage</span></strong><small>Szervizkezelő</small></div>
        </div>
        <div className="auth-intro">
          <span className="auth-kicker"><Wrench size={13} /> Műhely, egy helyen</span>
          <h1>Jó újra látni.</h1>
          <p>Lépj be a munkalapok és a műhelyed közös adatai eléréséhez.</p>
        </div>
        {authError && <div role="alert" className="auth-error">{authError}</div>}
        <Auth
          supabaseClient={supabase}
          redirectTo={callbackUrl}
          providers={[]}
          appearance={appearance}
          theme="light"
          localization={localization}
        />
        <p className="auth-footnote">A fiókodat csak a műhely meghívókódjával tudod a közös munkaterülethez kapcsolni.</p>
      </section>
    </main>
  );
}
