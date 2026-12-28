export const colors = { Orange: '#f59019', Green: '#48ba55', Red: '#e23c43', Blue: '#2889ed' }
export type Arrow = { from: string; to: string; color: keyof typeof colors }
export function toggleArrow(arrows: Arrow[], next: Arrow) {
  const old = arrows.find((a) => a.from === next.from && a.to === next.to)
  const rest = arrows.filter((a) => a !== old)
  return old?.color === next.color ? rest : [...rest, next]
}

// Unit coordinates are the centres of the displayed squares, including 10+ ranks.
export function squarePoint(square: string, width: number, height: number, flipped: boolean) {
  const x = square.charCodeAt(0) - 97 + 0.5,
    y = Number(square.slice(1)) - 0.5
  return flipped ? [width - x, y] : [x, height - y]
}

export function arrowPath([x, y]: number[], [tx, ty]: number[]) {
  const dx = Math.abs(tx - x),
    dy = Math.abs(ty - y)
  const knight = dx * dy === 2
  const mx = knight && dx === 2 ? tx : x,
    my = knight && dy === 2 ? ty : y
  const angle = Math.atan2(ty - my, tx - mx)
  const sx = tx - 0.35 * Math.cos(angle),
    sy = ty - 0.35 * Math.sin(angle)
  return {
    line: 'M' + x + ' ' + y + (knight ? ' L' + mx + ' ' + my : '') + ' L' + sx + ' ' + sy,
    angle: (angle * 180) / Math.PI,
  }
}
