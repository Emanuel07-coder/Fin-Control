import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Mail, Loader2, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import api from "../services/api";

const schema = z.object({ email: z.string().email("Email inválido") });
type FormInput = z.infer<typeof schema>;

const ForgotPassword: React.FC = () => {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormInput>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormInput) => {
    setError(null);
    try {
      await api.post("/auth/forgot-password", data);
      setSent(true);
    } catch {
      setError("Não foi possível processar o pedido. Tente novamente.");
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
            <Mail className="w-8 h-8 text-gold-accent" strokeWidth={1.5} />
          </div>
          <h1 className="text-4xl font-display font-bold text-paper-dark mb-2">Esqueci minha senha</h1>
          <p className="text-sm text-paper-dark/60">
            Informe seu e-mail e enviaremos um link para redefinir a senha.
          </p>
        </div>

        <div className="panel-premium">
          {sent ? (
            <p className="p-4 rounded-lg border border-gold-accent/30 bg-gold-accent/10 text-paper-dark text-sm">
              Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.
              Confira também a caixa de spam.
            </p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {error && (
                <p className="p-4 rounded-lg border border-burgundy-text/20 bg-burgundy-quiet/10 text-burgundy-text text-sm">
                  {error}
                </p>
              )}
              <div>
                <label htmlFor="email" className="label-uppercase mb-2 block">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-paper-dark/40" strokeWidth={1.5} />
                  <Input id="email" type="email" className="pl-10" placeholder="seu@email.com" {...register("email")} />
                </div>
                {errors.email && <p className="mt-1.5 text-xs text-burgundy-text">{errors.email.message}</p>}
              </div>
              <Button type="submit" variant="primary" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {isSubmitting ? "Enviando..." : "Enviar link de recuperação"}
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

export default ForgotPassword;
