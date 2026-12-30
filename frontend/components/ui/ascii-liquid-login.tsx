"use client";

import React, { useRef, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import {
  AsciiLiquidStage,
  type AsciiLiquidStageHandle,
} from "@/components/ui/AsciiLiquidStage";
import type { GlyphStyle, MotionSpeed } from "@/lib/asciiLiquidWater";

export type { GlyphStyle, MotionSpeed };
export type AuthMode = "signin" | "signup";

export interface AsciiLiquidLoginProps {
  title?: string;
  subtitle?: string | null;
  backLabel?: string;
  motionSpeed?: MotionSpeed;
  glyphStyle?: GlyphStyle;
  backgroundGlyphOpacity?: number;
  customImageSrc?: string | null;
  showImageUpload?: boolean;
  dissolveOnSuccess?: boolean;
  successTitle?: string;
  isCoverMode?: boolean;
  enterLabel?: string;
  onEnterFromCover?: () => void;
  onSubmit?: (data: { mode: AuthMode; email: string; password: string }) => unknown;
  onDissolveEnd?: () => void;
  onForgotPassword?: () => void;
  onImageChange?: (file: File | null) => void;
  onBack?: () => void;
  className?: string;
}

type Field = "email" | "password";
interface Feedback {
  type: "error" | "success";
  text: string;
  field?: Field;
}
type Phase = "idle" | "dissolving" | "done";

const INK = "#151310";
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const FOCUS_ON_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";
const FOCUS_ON_LIGHT =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151310]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f4f0e8]";

export function AsciiLiquidLogin({
  title = "Where Knowledge\nComes Alive",
  subtitle = null,
  backLabel = "Back",
  motionSpeed = "flow",
  glyphStyle = "ascii",
  backgroundGlyphOpacity = 0.32,
  customImageSrc = null,
  showImageUpload = true,
  dissolveOnSuccess = true,
  successTitle = "You’re in.",
  isCoverMode = false,
  enterLabel = "Continue",
  onEnterFromCover,
  onSubmit,
  onDissolveEnd,
  onForgotPassword,
  onImageChange,
  onBack,
  className = "",
}: AsciiLiquidLoginProps) {
  const stageRef = useRef<AsciiLiquidStageHandle>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");

  const switchMode = () => {
    setIsSignUp((s) => !s);
    setPassword("");
    setShowPassword(false);
    setFeedback(null);
  };

  const fail = (field: Field | undefined, text: string) => {
    setFeedback({ type: "error", field, text });
    if (field === "email") emailRef.current?.focus();
    if (field === "password") passwordRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending || phase !== "idle") return;
    const cleanEmail = email.trim();
    if (!cleanEmail) return fail("email", "Enter your email address.");
    if (!EMAIL_RE.test(cleanEmail))
      return fail("email", "That email address doesn’t look right.");
    if (!password) return fail("password", "Enter your password.");
    if (isSignUp && password.length < 8)
      return fail("password", "Use at least 8 characters.");

    setPending(true);
    setFeedback(null);
    stageRef.current?.ripple(1.4);
    try {
      if (onSubmit) {
        await onSubmit({
          mode: isSignUp ? "signup" : "signin",
          email: cleanEmail,
          password,
        });
      } else {
        await new Promise((r) => setTimeout(r, 900));
      }
      setPending(false);
      if (dissolveOnSuccess) {
        setPhase("dissolving");
        stageRef.current?.dissolve(submitRef.current, () => {
          setPhase("done");
          onDissolveEnd?.();
        });
      } else {
        setFeedback({
          type: "success",
          text: isSignUp
            ? "Account created. Check your inbox to confirm."
            : `Signed in as ${cleanEmail}.`,
        });
      }
    } catch (err) {
      setPending(false);
      fail(
        undefined,
        (err instanceof Error && err.message) || "Something went wrong. Please try again.",
      );
    }
  };

  const resetAfterSuccess = () => {
    stageRef.current?.resetDissolve();
    setPhase("idle");
    setPassword("");
    setShowPassword(false);
    setFeedback(null);
  };

  const eyebrow = subtitle ?? (isSignUp ? "Sign up to" : "Login to");
  const emailInvalid = feedback?.type === "error" && feedback.field === "email";
  const passwordInvalid = feedback?.type === "error" && feedback.field === "password";
  const locked = pending || phase !== "idle";

  const inputBase =
    "h-12 w-full rounded-xl border bg-white px-4 text-[14px] text-[#151310] placeholder:text-[#6e675d] outline-none transition-[border-color,background-color,box-shadow] focus:bg-white focus:ring-4 disabled:cursor-not-allowed disabled:opacity-60 [&:-webkit-autofill]:[-webkit-text-fill-color:#151310] [&:-webkit-autofill]:shadow-[inset_0_0_0_100px_#ffffff] ";
  const inputState = (invalid: boolean) =>
    invalid
      ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/10"
      : "border-[#e2dccf] hover:border-[#d1c9ba] focus:border-[#151310]/45 focus:ring-[#151310]/[0.06]";

  return (
    <AsciiLiquidStage
      ref={stageRef}
      motionSpeed={motionSpeed}
      glyphStyle={glyphStyle}
      backgroundGlyphOpacity={backgroundGlyphOpacity}
      customImageSrc={customImageSrc}
      showImageUpload={showImageUpload}
      onImageChange={onImageChange}
      cardAriaLabel={isCoverMode ? "Welcome" : isSignUp ? "Create account" : "Log in"}
      className={className}
      sceneHidden={phase === "done"}
      underlay={
        phase !== "idle" ? (
          <div
            className="absolute inset-0 grid place-items-center px-6 text-center text-white"
            style={{
              background: "radial-gradient(120% 90% at 50% 40%, #0d2033 0%, #06111c 70%)",
            }}
          >
            {phase === "done" && (
              <div aria-live="polite">
                <p className="text-[15px] font-medium text-white/60">
                  {isSignUp ? "Account created for" : "Signed in as"} {email.trim()}
                </p>
                <h2 className="mt-2 text-[40px] font-medium leading-[1.06] tracking-[-0.025em] sm:text-[48px]">
                  {successTitle}
                </h2>
                <button
                  type="button"
                  onClick={resetAfterSuccess}
                  className={`mt-8 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 text-[15px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20 ${FOCUS_ON_DARK}`}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to login
                </button>
              </div>
            )}
          </div>
        ) : null
      }
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className={`group -ml-1.5 inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-[12px] font-normal text-[#151310] transition-opacity hover:opacity-70 ${FOCUS_ON_LIGHT}`}
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
          {backLabel}
        </button>
      ) : null}

      <div className="flex flex-1 flex-col justify-center pt-6">
        <p className="text-[14px] font-normal leading-tight text-[#151310]">{eyebrow}</p>
        <h1 className="mt-2 text-[30px] font-medium leading-[1.08] tracking-[-0.02em] sm:text-[34px] lg:text-[40px]">
          {title.split("\n").map((line, i) => (
            <span key={i} className="block whitespace-nowrap">
              {line}
            </span>
          ))}
        </h1>

        {isCoverMode ? (
          <button
            type="button"
            onClick={() => {
              stageRef.current?.ripple(1.8);
              onEnterFromCover?.();
            }}
            className={`mt-8 h-12 w-full cursor-pointer rounded-xl text-[14px] font-medium text-white transition-colors hover:bg-black ${FOCUS_ON_LIGHT}`}
            style={{ backgroundColor: INK }}
          >
            {enterLabel}
          </button>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-8 flex flex-col">
            <label className="block">
              <span className="sr-only">Email</span>
              <input
                ref={emailRef}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                placeholder="Enter email"
                value={email}
                disabled={locked}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (feedback?.field === "email" || feedback?.type === "success")
                    setFeedback(null);
                }}
                aria-invalid={emailInvalid || undefined}
                className={inputBase + inputState(emailInvalid)}
              />
            </label>
            {emailInvalid && (
              <p role="alert" className="mt-2 text-[12px] text-rose-600">
                {feedback?.text}
              </p>
            )}

            <label className="mt-3 block">
              <span className="sr-only">Password</span>
              <span className="relative block">
                <input
                  ref={passwordRef}
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  placeholder={isSignUp ? "Create a password" : "Enter password"}
                  value={password}
                  disabled={locked}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (feedback?.field === "password" || feedback?.type === "success")
                      setFeedback(null);
                  }}
                  aria-invalid={passwordInvalid || undefined}
                  className={`${inputBase}${inputState(passwordInvalid)} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  disabled={locked}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className={`absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-[#151310]/45 transition-colors hover:bg-[#151310]/5 hover:text-[#151310] disabled:opacity-50 ${FOCUS_ON_LIGHT}`}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>

            {passwordInvalid && (
              <p role="alert" className="mt-2 text-[12px] text-rose-600">
                {feedback?.text}
              </p>
            )}

            {!isSignUp && onForgotPassword && (
              <button
                type="button"
                onClick={onForgotPassword}
                disabled={locked}
                className={`mt-3 self-start cursor-pointer rounded text-[12px] font-normal text-[#151310]/70 underline-offset-4 transition-colors hover:text-[#151310] hover:underline ${FOCUS_ON_LIGHT}`}
              >
                Forgot password?
              </button>
            )}

            <button
              ref={submitRef}
              type="submit"
              disabled={locked}
              aria-busy={pending || undefined}
              className={`mt-6 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-[14px] font-medium text-white transition-[background-color,transform] hover:bg-black active:scale-[0.99] disabled:cursor-progress ${FOCUS_ON_LIGHT}`}
              style={{ backgroundColor: INK }}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {pending
                ? isSignUp
                  ? "Creating account…"
                  : "Signing in…"
                : isSignUp
                  ? "Create account"
                  : enterLabel}
            </button>

            <p
              role={feedback?.type === "error" ? "alert" : "status"}
              className={`text-center text-[12px] ${
                feedback && !feedback.field ? "mt-3" : "sr-only"
              } ${feedback?.type === "error" ? "text-rose-600" : "text-emerald-700"}`}
            >
              {feedback && !feedback.field ? feedback.text : ""}
            </p>

            <p className="mt-6 text-center text-[12px] font-normal text-[#151310]">
              {isSignUp ? "Already have an account?" : "Don’t have an account?"}{" "}
              <button
                type="button"
                onClick={switchMode}
                disabled={locked}
                className={`cursor-pointer rounded font-semibold text-[#151310] underline-offset-4 hover:underline ${FOCUS_ON_LIGHT}`}
              >
                {isSignUp ? "Log in" : "Sign up"}
              </button>
            </p>
          </form>
        )}
      </div>
    </AsciiLiquidStage>
  );
}

export default AsciiLiquidLogin;
