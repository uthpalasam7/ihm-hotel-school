import { Pipe, PipeTransform } from '@angular/core';

export interface HelpTextPart {
  text: string;
  /** True for an on-screen label written in “curly quotes”, shown as a button-like chip. */
  label: boolean;
}

/** Splits guide text so on-screen labels (“Submit attendance”) can be shown as chips. */
@Pipe({ name: 'helpText' })
export class HelpTextPipe implements PipeTransform {
  transform(value: string): HelpTextPart[] {
    const parts: HelpTextPart[] = [];
    const pattern = /“([^”]+)”/g;
    let last = 0;
    for (const match of value.matchAll(pattern)) {
      if (match.index > last) parts.push({ text: value.slice(last, match.index), label: false });
      parts.push({ text: match[1], label: true });
      last = match.index + match[0].length;
    }
    if (last < value.length) parts.push({ text: value.slice(last), label: false });
    return parts;
  }
}
