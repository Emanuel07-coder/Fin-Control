import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Lock, Loader2, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AxiosError } from "axios";
import api from "../services/api";

const schema = z
  .object({
    password: z.string().min(8, "Senha deve ter pelo menos 8 caracteres").max(72),
    confirmPassword: z.string().min(1, "Confirme a nova senha"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "As senhas não conferem",
    path: ["confirmPassword"],
  });
type FormInput = z.infer<typeof schema>;

const ResetPassword: React.FC = () => {
  const [searchParams] = useSearchParams();
  // Captura o token uma única vez: ele é removido da URL logo abaixo e
  // não pode depender de searchParams depois disso.
  const [token] = useState(() => searchParams.get("token") ?? "");

  // Remove o token da URL (histórico, logs, Referer, print de tela)
  // assim que ele é lido, preservando os demais parâmetros.
  useEffect(() => {
    if (!token) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("token");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [token]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : "Link inválido: token ausente. Solicite um novo link.");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormInput>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormInput) => {
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, password: data.password });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof AxiosError
          ? err.response?.data?.error || "Link inválido ou expirado. Solicite um novo."
          : "Não foi possível redefinir a senha. Tente novamente."
      );
    }
  };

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
            <Lock className="w-8 h-8 text-gold-accent" strokeWidth={1.5} />
          </div>
          <h1 className="text-4xl font-display font-bold text-paper-dark mb-2">Nova senha</h1>
          <p className="text-sm text-paper-dark/60">Escolha uma nova senha para sua conta.</p>
        </div>

        <div className="panel-premium">
          {done ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-gold-accent mx-auto" />
              <p className="text-paper-dark text-sm">Senha redefinida com sucesso.</p>
              <Link to="/login" className="inline-block text-gold-accent hover:text-gold-light font-medium">
                Ir para o login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {error && (
                <p className="p-4 rounded-lg border border-burgundy-text/20 bg-burgundy-quiet/10 text-burgundy-text text-sm">
                  {error}
                </p>
              )}
              <div>
                <label htmlFor="password" className="label-uppercase mb-2 block">Nova senha</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-paper-dark/40" strokeWidth={1.5} />
                  <Input id="password" type="password" className="pl-10" placeholder="********" {...register("password")} />
                </div>
                {errors.password && <p className="mt-1.5 text-xs text-burgundy-text">{errors.password.message}</p>}
              </div>
              <div>
                <label htmlFor="confirmPassword" className="label-uppercase mb-2 block">Confirmar nova senha</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-paper-dark/40" strokeWidth={1.5} />
                  <Input id="confirmPassword" type="password" className="pl-10" placeholder="********" {...register("confirmPassword")} />
                </div>
                {errors.confirmPassword && (
                  <p className="mt-1.5 text-xs text-burgundy-text">{errors.confirmPassword.message}</p>
                )}
              </div>
              <Button type="submit" variant="primary" className="w-full" disabled={isSubmitting || !token}>
                {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {isSubmitting ? "Salvando..." : "Redefinir senha"}
              </Button>
            </form>
          )}
        </div>

        <p className="text-center text-sm text-paper-dark/60">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-gold-accent hover:text-gold-light transition-colors font-medium">
            <ArrowLeft className="w-4 h-4" /> Voltar ao login
          </Link>
        </p>
      </motion.div>
    </div>
  );
};

export default ResetPassword;
