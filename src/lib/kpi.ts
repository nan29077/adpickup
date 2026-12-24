// 광고 목표(KPI) 값과 화면 문구
export const KPI_LABELS: Record<string, string> = {
  views: "조회수", likes: "좋아요", comments: "댓글", shares: "공유", link_clicks: "링크 클릭", conversions: "전환수",
};

export const kpiLabel = (value: string): string => KPI_LABELS[value] ?? value;
