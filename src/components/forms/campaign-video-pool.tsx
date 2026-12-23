"use client";

import { useEffect, useRef, useState } from "react";
import { IconUpload, IconX, IconFilm, IconPlus } from "@/components/icons";
import { uploadPrivateFile } from "@/lib/upload-client";

interface PoolVideo {
  url: string;
  fileData: string;
  fileName: string;
  fileType: string;
}
interface PoolItem extends PoolVideo { key: string; }

interface Props {
  /** 배포 건수 N — 영상은 1~N개까지 등록 가능 */
  maxCount: number;
  /** 안내 문구 */
  hint?: string;
  /** 미리 채울 영상 (임시 저장한 내용이나 복사한 광고) */
  initial?: PoolVideo[];
  /** 영상 목록이 바뀔 때 */
  onChange?: (videos: PoolVideo[]) => void;
}

let __seq = 0;
const newKey = () => `pv_${Date.now()}_${__seq++}`;

/**
 * 운영자가 배포할 영상을 1~N개 직접 등록하는 입력.
 * 각 항목은 URL 또는 파일(비공개 저장소 업로드 → /api/files/<id>) 중 하나로 입력한다.
 * 폼 전송용 hidden input:
 *   pool_video_count
 *   pool_video_{i}_url / _file_data / _file_name / _file_type
 */
export function CampaignVideoPool({ maxCount, hint, initial, onChange }: Props) {
  const [items, setItems] = useState<PoolItem[]>(() => (initial?.length ? initial : [{ url: "", fileData: "", fileName: "", fileType: "" }]).map((v) => ({ ...v, key: newKey() })));
  const cap = Math.max(1, maxCount || 1);

  const update = (key: string, patch: Partial<PoolItem>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const add = () =>
    setItems((prev) =>
      prev.length >= cap
        ? prev
        : [...prev, { key: newKey(), url: "", fileData: "", fileName: "", fileType: "" }]
    );

  const remove = (key: string) =>
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.key !== key)));

  // 유효(URL 또는 파일이 있는) 항목만 직렬화
  const valid = items.filter((it) => it.url.trim() || it.fileData);
  useEffect(() => {
    onChange?.(items.filter((it) => it.url.trim() || it.fileData).map(({ url, fileData, fileName, fileType }) => ({ url, fileData, fileName, fileType })));
  }, [items, onChange]);

  return (
    <div className="space-y-3">
      <input type="hidden" name="pool_video_count" value={valid.length} />
      {valid.map((it, i) => (
        <span key={`hid_${it.key}`}>
          <input type="hidden" name={`pool_video_${i}_url`} value={it.url.trim()} />
          <input type="hidden" name={`pool_video_${i}_file_data`} value={it.fileData} />
          <input type="hidden" name={`pool_video_${i}_file_name`} value={it.fileName} />
          <input type="hidden" name={`pool_video_${i}_file_type`} value={it.fileType} />
        </span>
      ))}

      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">
          배포할 영상 ({valid.length}/{cap})
        </span>
        <span className="text-xs text-gray-400">영상 1개당 크리에이터 1명에게 배타 분배됩니다</span>
      </div>

      {items.map((it, idx) => (
        <PoolRow
          key={it.key}
          index={idx}
          item={it}
          canRemove={items.length > 1}
          onChange={(patch) => update(it.key, patch)}
          onRemove={() => remove(it.key)}
        />
      ))}

      {items.length < cap && (
        <button
          type="button"
          onClick={add}
          className="flex items-center gap-1.5 rounded-xl border border-dashed border-brand-purple/50 px-3 py-2 text-sm font-medium text-brand-purple hover:bg-purple-50/40"
        >
          <IconPlus size={16} /> 영상 추가
        </button>
      )}
      {hint && <p className="text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

function PoolRow({
  index,
  item,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  item: PoolItem;
  canRemove: boolean;
  onChange: (patch: Partial<PoolItem>) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setLoading(true);
    onChange({ fileData: "", fileName: file.name, fileType: file.type });
    const result = await uploadPrivateFile(file);
    if ("url" in result) {
      onChange({ fileData: result.url, fileName: file.name, fileType: file.type });
    } else {
      setError(result.error);
      onChange({ fileData: "", fileName: "", fileType: "" });
      if (inputRef.current) inputRef.current.value = "";
    }
    setLoading(false);
  };

  const clearFile = () => {
    setError(null);
    onChange({ fileData: "", fileName: "", fileType: "" });
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-500">영상 #{index + 1}</span>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="grid h-11 w-11 place-items-center text-gray-400 hover:text-red-500"
            aria-label="영상 제거"
          >
            <IconX size={14} />
          </button>
        )}
      </div>

      <input
        type="url"
        aria-label={`영상 ${index + 1} URL`}
        value={item.url}
        onChange={(e) => onChange({ url: e.target.value })}
        placeholder="https://.../video.mp4 (영상 URL)"
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-purple focus:outline-none"
      />

      {item.fileName ? (
        <div className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2">
          <IconFilm size={16} className="shrink-0 text-brand-purple" />
          <span className="flex-1 truncate text-sm text-gray-700">{item.fileName}</span>
          {loading && <span className="text-xs text-gray-400">업로드 중...</span>}
          {!loading && (
            <button type="button" onClick={clearFile} className="grid h-11 w-11 place-items-center text-gray-400 hover:text-red-500" aria-label="파일 제거">
              <IconX size={14} />
            </button>
          )}
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 bg-white px-3 py-2 text-center hover:border-brand-purple">
          <IconUpload size={16} className="text-gray-400" />
          <span className="text-xs font-medium text-gray-500">또는 영상 파일 첨부</span>
          <input ref={inputRef} type="file" accept="video/mp4,video/quicktime" onChange={handleFile} className="hidden" />
        </label>
      )}
      {error && <p className="text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}
