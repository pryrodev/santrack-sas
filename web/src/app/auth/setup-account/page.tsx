"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Dices, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { createClient } from "@/lib/supabase/client";

function generateSecurePassword() {
  const groups = [
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "abcdefghijkmnopqrstuvwxyz",
    "23456789",
    "!@#$%&*+-=?_",
  ];
  const allCharacters = groups.join("");
  const randomIndex = (limit: number) => {
    const range = 256 - (256 % limit);
    const byte = new Uint8Array(1);
    do crypto.getRandomValues(byte); while (byte[0] >= range);
    return byte[0] % limit;
  };
  const password = groups.map((group) => group[randomIndex(group.length)]);
  for (let index = password.length; index < 24; index += 1) {
    password.push(allCharacters[randomIndex(allCharacters.length)]);
  }
  for (let index = password.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    [password[index], password[swapIndex]] = [password[swapIndex], password[index]];
  }
  return password.join("");
}

export default function SetupAccountPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      toast.error("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("The passwords do not match.");
      return;
    }

    setPending(true);
    const supabase = createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setPending(false);
      toast.error("This invitation link is no longer active. Ask a SANTRACK administrator for a new one.");
      router.replace("/login");
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Your account is ready.");
    router.replace("/platform");
    router.refresh();
  }

  function generatePassword() {
    const generated = generateSecurePassword();
    setPassword(generated);
    setConfirmPassword(generated);
    setPasswordVisible(true);
    toast.info("Password generated and filled into both fields. Save it before continuing.");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-md py-xl text-on-surface">
      <section className="grid w-full max-w-md gap-lg border border-outline-variant bg-surface p-xl shadow-xs">
        <header className="grid gap-1">
          <h1 className="font-headline-xl text-headline-xl">Set up your SANTRACK account</h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Choose a password to finish accepting your administrator invitation.</p>
        </header>
        <form onSubmit={submit} className="grid gap-md">
          <label className="grid gap-2 font-body-md text-body-md font-medium">
            Password
            <span className="flex items-center gap-2">
              <Input className="min-w-0 flex-1" type={passwordVisible ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
              <TooltipProvider delay={250}>
                <Tooltip>
                  <TooltipTrigger render={<Button type="button" variant="outline" size="icon" aria-label="Generate a secure password" onClick={generatePassword} />}>
                    <Dices aria-hidden="true" />
                  </TooltipTrigger>
                  <TooltipContent>Generate password</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <TooltipProvider delay={250}>
                <Tooltip>
                  <TooltipTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={passwordVisible ? "Hide password" : "Show password"} onClick={() => setPasswordVisible((visible) => !visible)} />}>
                    {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </TooltipTrigger>
                  <TooltipContent>{passwordVisible ? "Hide password" : "Show password"}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </span>
          </label>
          <label className="grid gap-2 font-body-md text-body-md font-medium">
            Confirm password
            <Input type={passwordVisible ? "text" : "password"} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          </label>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Setting up account…" : "Set password and continue"}
          </Button>
        </form>
      </section>
    </main>
  );
}
