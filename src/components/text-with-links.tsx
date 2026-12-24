import { Fragment } from "react";
import { isHttpUrl, safeHref } from "@/lib/url";

/** 여러 개를 띄어쓰기나 쉼표로 적은 글에서 http(s) 주소만 각각 링크로 바꾼다 */
export function TextWithLinks({ text }: { text: string }) {
  return (
    <>
      {text.split(/([\s,]+)/).map((part, i) => isHttpUrl(part)
        ? <a key={i} href={safeHref(part)} target="_blank" rel="noreferrer" className="break-all text-brand-purple underline">{part}</a>
        : <Fragment key={i}>{part}</Fragment>)}
    </>
  );
}
