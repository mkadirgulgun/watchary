export async function shareCard(_view: unknown, lines: string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Kart oluşturulamadı");
  const fill = ctx.createLinearGradient(0, 0, 1080, 1920);
  fill.addColorStop(0, "#422514");
  fill.addColorStop(0.45, "#12131d");
  fill.addColorStop(1, "#090a0f");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 1080, 1920);
  const text = (line: string, y: number, size: number, color: string) => {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px sans-serif";
    ctx.fillText(line, 85, y, 910);
  };
  text("W   WATCHARY", 146, 54, "#ffb430");
  lines.forEach((line, i) =>
    text(line, 350 + i * 180, i === 1 ? 96 : i === 0 ? 80 : 58, i === 1 ? "#ffb430" : "#f8f5ef"),
  );
  ctx.fillStyle = "#ffb430";
  ctx.fillRect(85, 1750, 910, 8);
  text("FİLM  /  DİZİ  /  GÜNLÜK", 1830, 36, "#b3b3bc");
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "watchary.png";
  a.click();
}
