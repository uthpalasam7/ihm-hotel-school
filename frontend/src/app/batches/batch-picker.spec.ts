import { FormControl } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { batchPickerOptions } from './batch-picker';
import { Batch } from './batch.models';
import { BatchService } from './batch.service';

const batch = { id: 7, batchNumber: '2026/CK01', course: { name: 'Cookery' } } as unknown as Batch;

describe('batchPickerOptions', () => {
  afterEach(() => vi.useRealTimers());

  function setup() {
    const control = new FormControl<string | Batch>('', { nonNullable: true });
    const opened = new Subject<void>();
    const list = vi.fn(() => of({ content: [batch], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    const results: Batch[][] = [];
    batchPickerOptions(control, opened, { list } as unknown as BatchService).subscribe((options) => results.push(options));
    return { control, opened, list, results };
  }

  it('lists recent batches as soon as the field is opened, before anything is typed', () => {
    const { opened, list, results } = setup();
    opened.next();
    expect(list).toHaveBeenCalledWith({ page: 0, size: 20 });
    expect(results).toEqual([[batch]]);
  });

  it('narrows the list by the typed text after a short pause', () => {
    vi.useFakeTimers();
    const { control, list } = setup();
    control.setValue(' CK0 ');
    expect(list).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(list).toHaveBeenCalledWith({ search: 'CK0', page: 0, size: 20 });
  });

  it('keeps the typed text when reopened, and does not search when a batch is chosen', () => {
    vi.useFakeTimers();
    const { control, opened, list } = setup();
    control.setValue(batch);
    vi.advanceTimersByTime(250);
    expect(list).not.toHaveBeenCalled();
    opened.next();
    expect(list).toHaveBeenLastCalledWith({ page: 0, size: 20 });
    control.setValue('PRC', { emitEvent: false });
    opened.next();
    expect(list).toHaveBeenLastCalledWith({ search: 'PRC', page: 0, size: 20 });
  });
});
