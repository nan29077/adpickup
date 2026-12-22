"use client";

import { useEffect } from "react";

/**
 * React 19 는 <form action={함수}> 제출이 끝나면 form.reset() 으로 입력값을 지운다.
 * 이 앱의 폼은 서버 검증 오류를 보여 준 뒤 사용자가 고쳐서 다시 제출하는 흐름이 많아,
 * 예전(React 18)처럼 입력값을 그대로 두도록 reset 이벤트를 취소한다.
 * (이 앱에는 type="reset" 버튼이 없다. 일부러 초기화하려는 폼은 data-allow-reset 속성을 붙이면 된다)
 */
export function KeepFormValues() {
  useEffect(() => {
    const onReset = (e: Event) => {
      const form = e.target;
      if (form instanceof HTMLFormElement && form.hasAttribute("data-allow-reset")) return;
      e.preventDefault();
    };
    document.addEventListener("reset", onReset, true);
    return () => document.removeEventListener("reset", onReset, true);
  }, []);
  return null;
}
