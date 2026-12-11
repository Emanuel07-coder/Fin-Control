import React, { useEffect, useRef, useState } from "react";
import { Mail, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AxiosError } from "axios";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

type Status = "loading" | "success" | "error";

const VerifyEmail: React.FC = () => {
  const [searchParams] = useSearchParams();
  // Captura o token uma única vez: ele é removido da URL logo abaixo e
  // não pode depender de searchParams depois disso.
  const [token] = useState(() => searchParams.get("token") ?? "");
  const { isAuthenticated } = useAuth();
  const [status, setStatus] = useState<Status>(token ? "loading" : "error");
  const [error, setError] = useState<string | null>(
    token ? null : "Link inválido: token ausente. Solicite um novo e-mail de verificação."
  );
  const calledRef = useRef(false);

  // Remove o token da URL (histórico, logs, Referer, print de tela)
  // assim que ele é lido, preservando os demais parâmetros.
  useEffect(() => {
    if (!token) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("token");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [token]);

  useEffect(() => {
    if (!token || calledRef.current) return;
    calledRef.current = true;
    api
      .post("/auth/verify-email", { token })
      .then(() => setStatus("success"))
      .catch((err) => {
        setStatus("error");
        setError(
          err instanceof AxiosError
            ? err.response?.data?.error || "Link inválido ou expirado. Solicite um novo."
            : "Não foi possível verificar o e-mail. Tente novamente."
        );
      });
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-rich-black px-4 py-12 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/3 left-1/4 w-96 h-96 bg-gold-accent/5 rounded-full blur-3xl" />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full space-y-8 relative z-10"
      >
        <div className="text-center">
          <div className="mx-auto w-16 h-16 rounded-lg bg-near-black border border-gold-accent/30 flex items-center justify-center mb-6">
            <Mail className="w-8 h-8 text-gold-accent" strokeWidth={1.5} />
          </div>
          <h1 className="text-4xl font-display font-bold text-paper-dark mb-2">Verificação de e-mail</h1>
        </div>

        <div className="panel-premium text-center space-y-4">
          {status === "loading" && (
            <>
              <Loader2 className="w-10 h-10 text-gold-accent mx-auto animate-spin" />
              <p className="text-paper-dark text-sm">Verificando seu e-mail...</p>
            </>
          )}
          {status === "success" && (
            <>
              <CheckCircle2 className="w-10 h-10 text-gold-accent mx-auto" />
              <p className="text-paper-dark text-sm">E-mail verificado com sucesso.</p>
              <Link
                to={isAuthenticated ? "/dashboard" : "/login"}
                className="inline-block text-gold-accent hover:text-gold-light font-medium"
              >
                {isAuthenticated ? "Ir para o dashboard" : "Ir para o login"}
              </Link>
            </>
          )}
          {status === "error" && (
            <>
              <XCircle className="w-10 h-10 text-burgundy-text mx-auto" />
              <p className="text-paper-dark text-sm">{error}</p>
              <Link
                to={isAuthenticated ? "/dashboard" : "/login"}
                className="inline-block text-gold-accent hover:text-gold-light font-medium"
              >
                {isAuthenticated ? "Ir para o dashboard" : "Ir para o login"}
              </Link>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default VerifyEmail;
