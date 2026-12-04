import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../../lib/toast';
import * as api from './feesApi';
import type {
  AddInvoiceLineInput,
  FeeStructureInput,
  GenerateInvoicesInput,
  RecordPaymentInput,
  ReversePaymentInput,
  UpdateDiscountsInput,
  WaiveInvoiceLineInput,
} from '@shared/schemas/fees';

export const feeKeys = {
  structures: (sessionId: string) => ['fees', 'structures', sessionId] as const,
  profiles: (sessionId: string) => ['fees', 'profiles', sessionId] as const,
  studentProfile: (sessionId: string, studentId: string) =>
    ['fees', 'profile', sessionId, studentId] as const,
  invoices: (sessionId: string) => ['fees', 'invoices', sessionId] as const,
  studentInvoices: (studentId: string) => ['fees', 'student-invoices', studentId] as const,
  payments: (sessionId: string) => ['fees', 'payments', sessionId] as const,
  studentPayments: (studentId: string) => ['fees', 'student-payments', studentId] as const,
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Operation failed';
}

export function useFeeStructures(sessionId: string) {
  return useQuery({
    queryKey: feeKeys.structures(sessionId),
    queryFn: () => api.listFeeStructures(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useSaveFeeStructure(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: FeeStructureInput) => api.saveFeeStructure(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: feeKeys.structures(sessionId) });
      toast('success', 'Fee structure saved');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useSessionFeeProfiles(sessionId: string) {
  return useQuery({
    queryKey: feeKeys.profiles(sessionId),
    queryFn: () => api.listSessionFeeProfiles(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useStudentFeeProfile(sessionId: string, studentId: string) {
  return useQuery({
    queryKey: feeKeys.studentProfile(sessionId, studentId),
    queryFn: () => api.getStudentFeeProfile(sessionId, studentId),
    enabled: Boolean(sessionId && studentId),
  });
}

export function useUpdateStudentDiscounts(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateDiscountsInput) => api.updateStudentDiscounts(input),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: feeKeys.profiles(sessionId) });
      void qc.invalidateQueries({ queryKey: feeKeys.studentProfile(sessionId, vars.studentId) });
      toast('success', 'Student discounts updated');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useSessionInvoices(sessionId: string) {
  return useQuery({
    queryKey: feeKeys.invoices(sessionId),
    queryFn: () => api.listSessionInvoices(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useStudentInvoices(studentId: string) {
  return useQuery({
    queryKey: feeKeys.studentInvoices(studentId),
    queryFn: () => api.listStudentInvoices(studentId),
    enabled: Boolean(studentId),
  });
}

export function useSessionPayments(sessionId: string) {
  return useQuery({
    queryKey: feeKeys.payments(sessionId),
    queryFn: () => api.listSessionPayments(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useStudentPayments(studentId: string) {
  return useQuery({
    queryKey: feeKeys.studentPayments(studentId),
    queryFn: () => api.listStudentPayments(studentId),
    enabled: Boolean(studentId),
  });
}

export function useGenerateInvoices(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GenerateInvoicesInput) => api.generateInvoices(input),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: feeKeys.invoices(sessionId) });
      if (res.created > 0) {
        toast('success', `Generated ${res.created} voucher(s) (skipped ${res.skipped} existing)`);
      } else if (res.skipped > 0) {
        toast('info', `All ${res.skipped} vouchers already exist — no duplicates created`);
      } else {
        toast('info', 'No eligible students found for voucher generation');
      }
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useAddInvoiceLine(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddInvoiceLineInput) => api.addInvoiceLine(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: feeKeys.invoices(sessionId) });
      toast('success', 'Invoice updated');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useWaiveInvoiceLine(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: WaiveInvoiceLineInput) => api.waiveInvoiceLine(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: feeKeys.invoices(sessionId) });
      toast('success', 'Line waived');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useRecordPayment(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPaymentInput) => api.recordPayment(input),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: feeKeys.invoices(sessionId) });
      void qc.invalidateQueries({ queryKey: feeKeys.payments(sessionId) });
      toast('success', `Payment recorded — Receipt ${res.receiptNo}`);
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useReversePayment(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReversePaymentInput) => api.reversePayment(input),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: feeKeys.invoices(sessionId) });
      void qc.invalidateQueries({ queryKey: feeKeys.payments(sessionId) });
      toast('success', `Payment ${res.receiptNo} reversed`);
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}
