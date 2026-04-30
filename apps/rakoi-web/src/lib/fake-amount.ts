export function fakeAmount(memberId: string, row: number): number {
  const s = memberId + row;
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h) ^ s.charCodeAt(i);
  }
  return 500 + (Math.abs(h) % 9001);
}
