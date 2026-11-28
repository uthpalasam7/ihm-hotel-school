import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, Subject, expand, map, reduce, tap } from 'rxjs';
import { PageResponse } from '../shared/page.model';
import { Branch, BranchRequest, BranchStatus } from './branch.models';

@Injectable({ providedIn: 'root' })
export class BranchService {
  private readonly http = inject(HttpClient);
  private readonly changedSubject = new Subject<void>();

  /** Emits after a branch is created, edited or has its status changed. */
  readonly changed$ = this.changedSubject.asObservable();

  list(filters: { search?: string; status?: string; page?: number; size?: number } = {}): Observable<PageResponse<Branch>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 20);
    if (filters.search) {
      params = params.set('search', filters.search);
    }
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    return this.http.get<PageResponse<Branch>>('/api/v1/branches', { params });
  }

  listAllActive(): Observable<Branch[]> {
    const size = 100;
    return this.list({ status: 'ACTIVE', page: 0, size }).pipe(
      expand((page) => page.page + 1 < page.totalPages
        ? this.list({ status: 'ACTIVE', page: page.page + 1, size })
        : EMPTY),
      reduce((branches, page) => [...branches, ...page.content], [] as Branch[]),
      map((branches) => branches.sort((left, right) => left.code.localeCompare(right.code))),
    );
  }

  get(id: number): Observable<Branch> {
    return this.http.get<Branch>(`/api/v1/branches/${id}`);
  }

  create(request: BranchRequest): Observable<Branch> {
    return this.http.post<Branch>('/api/v1/branches', request).pipe(tap(() => this.changedSubject.next()));
  }

  update(id: number, request: BranchRequest): Observable<Branch> {
    return this.http.put<Branch>(`/api/v1/branches/${id}`, request).pipe(tap(() => this.changedSubject.next()));
  }

  changeStatus(id: number, status: BranchStatus, reason: string): Observable<Branch> {
    return this.http.patch<Branch>(`/api/v1/branches/${id}/status`, { status, reason })
      .pipe(tap(() => this.changedSubject.next()));
  }
}
