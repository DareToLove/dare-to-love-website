"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button";
import { Turnstile } from "@/components/Turnstile";
import { buyProduct, submitShopInterest, type ShopFormState } from "@/app/(public)/shop/actions";
import { inputCls, labelCls, textareaCls } from "@/components/form-styles";

const initial: ShopFormState = { problems: [] };

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? "Sending…" : label}
    </Button>
  );
}

function Problems({ problems }: { problems: string[] }) {
  if (!problems.length) return null;
  return (
    <div role="alert" className="rounded-lg border-2 border-brand bg-brand-tint px-4 py-3 text-lg">
      <ul className="list-disc pl-6">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

/** Name, email, phone - the same three boxes on both forms. */
function Contact({ prefix, twoNames }: { prefix: string; twoNames: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {twoNames ? (
        <>
          <div>
            <label htmlFor={`${prefix}-first`} className={labelCls}>First name</label>
            <input id={`${prefix}-first`} name="firstName" autoComplete="given-name" className={inputCls} />
          </div>
          <div>
            <label htmlFor={`${prefix}-last`} className={labelCls}>Last name</label>
            <input id={`${prefix}-last`} name="lastName" autoComplete="family-name" className={inputCls} />
          </div>
        </>
      ) : (
        <div className="sm:col-span-2">
          <label htmlFor={`${prefix}-name`} className={labelCls}>Your name</label>
          <input id={`${prefix}-name`} name="name" autoComplete="name" className={inputCls} />
        </div>
      )}
      <div>
        <label htmlFor={`${prefix}-email`} className={labelCls}>Email</label>
        <input id={`${prefix}-email`} name="email" type="email" autoComplete="email" className={inputCls} />
      </div>
      <div>
        <label htmlFor={`${prefix}-phone`} className={labelCls}>
          Phone{twoNames ? "" : " (optional)"}
        </label>
        <input id={`${prefix}-phone`} name="phone" type="tel" autoComplete="tel" className={inputCls} />
      </div>
    </div>
  );
}

export function BuyForm({ productId, maxQuantity }: { productId: string; maxQuantity: number }) {
  const [state, action] = useActionState(buyProduct, initial);
  const prefix = `buy-${productId}`;
  return (
    <form action={action} className="mt-4 space-y-4">
      <Problems problems={state.problems} />
      <input type="hidden" name="productId" value={productId} />
      <div>
        <label htmlFor={`${prefix}-qty`} className={labelCls}>How many</label>
        <select id={`${prefix}-qty`} name="quantity" defaultValue="1" className={inputCls}>
          {Array.from({ length: maxQuantity }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      <Contact prefix={prefix} twoNames />
      <div>
        <label htmlFor={`${prefix}-pickup`} className={labelCls}>Where would you like to pick it up? (optional)</label>
        <input id={`${prefix}-pickup`} name="pickupNote" maxLength={500} placeholder="Your court and night, for example"
          className={inputCls} />
      </div>
      <fieldset>
        <legend className={labelCls}>Pay by</legend>
        <label className="flex min-h-12 items-center gap-3 text-lg">
          <input type="radio" name="paymentMethod" value="etransfer" defaultChecked className="h-6 w-6" />
          Interac e-transfer (no card fee)
        </label>
        <label className="flex min-h-12 items-center gap-3 text-lg">
          <input type="radio" name="paymentMethod" value="stripe" className="h-6 w-6" />
          Credit or debit card (2.4% card fee)
        </label>
      </fieldset>
      <Turnstile key={JSON.stringify(state)} />
      <Submit label="Buy" />
    </form>
  );
}

export function InterestForm({ productId }: { productId: string | null }) {
  const [state, action] = useActionState(submitShopInterest, initial);
  const prefix = `interest-${productId ?? "any"}`;
  return (
    <form action={action} className="mt-4 space-y-4">
      <Problems problems={state.problems} />
      <input type="hidden" name="productId" value={productId ?? ""} />
      <Contact prefix={prefix} twoNames={false} />
      <div>
        <label htmlFor={`${prefix}-message`} className={labelCls}>Anything we should know? (optional)</label>
        <textarea id={`${prefix}-message`} name="message" rows={3} maxLength={2000} className={textareaCls} />
      </div>
      <Turnstile key={JSON.stringify(state)} />
      <Submit label="I'm interested" />
    </form>
  );
}
