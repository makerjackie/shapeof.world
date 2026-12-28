/** Everyone starts at the cabinet, first visit or fiftieth. Only a link into the lamp bench opens there. */
export function opensAtBench(step: string, capture: boolean): boolean {
  return !capture && (step === 'tubes' || step === 'scan' || step === 'sign')
}
