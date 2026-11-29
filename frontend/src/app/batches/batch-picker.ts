import { FormControl } from '@angular/forms';
import { Observable, catchError, debounceTime, filter, map, merge, of, switchMap } from 'rxjs';
import { Batch } from './batch.models';
import { BatchService } from './batch.service';

/**
 * Options for a batch filter that works like a dropdown and a search box:
 * when the field is opened it lists the most recent batches the user can see,
 * and typing narrows the list by batch number or course.
 */
export function batchPickerOptions(
  control: FormControl<string | Batch>,
  opened: Observable<void>,
  batches: BatchService,
): Observable<Batch[]> {
  const typed = control.valueChanges.pipe(
    filter((value): value is string => typeof value === 'string'),
    debounceTime(250),
  );
  const shown = opened.pipe(map(() => (typeof control.value === 'string' ? control.value : '')));
  return merge(typed, shown).pipe(
    map((term) => term.trim()),
    switchMap((term) => batches.list(term ? { search: term, page: 0, size: 20 } : { page: 0, size: 20 }).pipe(
      map((result) => result.content),
      catchError(() => of([] as Batch[])),
    )),
  );
}
