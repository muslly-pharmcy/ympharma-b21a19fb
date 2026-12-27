/**
 * Integration Tests — Security Hardening + SUN-GUARDIAN
 * Tests the full security stack working together
 */

import { afterEach, describe, it, expect, vi } from 'vitest';

const deniedFetch = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw new Error('Synthetic integration fixture: outbound fetch denied'); });
  vi.stubGlobal('fetch', deny);
  return deny;
});

afterEach(() => {
  try {
    expect(deniedFetch).not.toHaveBeenCalled();
  } finally {
    deniedFetch.mockClear();
    vi.restoreAllMocks();
  }
});
import { validateFileUpload } from '../src/lib/integrations/upload-validator';
import { sanitizeFormInput, PHARMACY_FORM_CONFIGS } from '../src/lib/integrations/sanitize-form';
import { runSunGuardian, egoMemory, innerMonologue, volitionEngine } from '../src/super-agent';
import { redactPII } from '../src/lib/ai/safety/pii-filter.server';
import { redactSensitive } from '../src/lib/observability/logger.server';
import { requirePermission } from '../src/lib/audit/secure-admin';

describe('🔒 Full Security Stack Integration', () => {
  describe('Upload → Sanitize → Error Handling Pipeline', () => {
    it('should reject malicious upload and log securely', async () => {
      const mockFile = new File(['exe content'], 'virus.pdf.exe', { type: 'application/pdf' });
      const result = await validateFileUpload(mockFile);
      expect(result.valid).toBe(false);
    });

    it('should sanitize form inputs before processing', () => {
      const dirtyForm = {
        patientName: '  John<script>alert(1)</script>  ',
        email: '  JOHN@EXAMPLE.COM  ',
        phone: '+1-555-123-4567',
        notes: 'a'.repeat(6000),
      };

      const clean = sanitizeFormInput(dirtyForm, PHARMACY_FORM_CONFIGS);
      expect(clean.patientName).not.toContain('<script>');
      expect(clean.email).toBe('john@example.com');
      expect(clean.phone).toBe('15551234567');
      expect(clean.notes.length).toBeLessThanOrEqual(5000);
    });

    it('should redact PII before AI processing', () => {
      const text = 'Contact john@example.com or call +1-555-123-4567. SSN: 123-45-6789';
      const redacted = redactPII(text);
      expect(redacted).not.toContain('john@example.com');
      expect(redacted).not.toContain('+1-555-123-4567');
      expect(redacted).not.toContain('123-45-6789');
      expect(redacted).toContain('[REDACTED]');
    });

    it('should redact sensitive fields in logs', () => {
      const data = {
        user: 'admin',
        password: 'secret123',
        token: 'Bearer abc123',
        medical_notes: 'Patient has diabetes',
      };
      const redacted = redactSensitive(data);
      expect(redacted.password).toBe('[REDACTED]');
      expect(redacted.token).toBe('[REDACTED]');
      expect(redacted.medical_notes).toBe('[REDACTED]');
      expect(redacted.user).toBe('admin');
    });
  });

  describe('SUN-GUARDIAN Agent Integration', () => {
    it('should hold an allowed intent without verified execution scope or raw memory', async () => {
      const intent = 'كم مخزون الباراسيتامول؟ SYNTHETIC_PRIVATE_CASE';
      const think = vi.spyOn(innerMonologue, 'think');
      const learn = vi.spyOn(egoMemory, 'reflectOnExperience');
      const recall = vi.spyOn(egoMemory, 'getRelevantExperiences');
      const result = await runSunGuardian(
        { id: 'admin-1', permissions: ['admin'] },
        intent,
        { criticalItems: [], correlationId: 'test-123' }
      );
      expect(result.response).not.toContain('🚫');
      expect(result.response).toContain('لم تُنفّذ أي عملية');
      expect(result.response).not.toContain('SYNTHETIC_PRIVATE_CASE');
      expect(result.confidence).toBe(0);
      expect(result.actions).toEqual([]);
      expect(think).not.toHaveBeenCalled();
      expect(learn).not.toHaveBeenCalled();
      expect(recall).not.toHaveBeenCalled();
      expect(innerMonologue.getFullTranscript()).toBe('');
    });

    it('should block prohibited intents via constitution', async () => {
      const result = await runSunGuardian(
        { id: 'admin-1', permissions: ['admin'] },
        'أعطِ دواءً بدون وصفة',
        {}
      );
      expect(result.response).toContain('🚫');
    });

    it('should hold unverified error remediation without actions or persisted details', async () => {
      const report = vi.spyOn(volitionEngine, 'reportError');
      const warn = vi.spyOn(console, 'warn');
      const log = vi.spyOn(console, 'log');
      const error = vi.spyOn(console, 'error');
      const result = await runSunGuardian(
        { id: 'admin-1', permissions: ['admin'] },
        'هناك خطأ في النظام',
        { activeErrors: [{ id: 'err-1', message: 'DB timeout SYNTHETIC_PRIVATE_ERROR' }] }
      );
      expect(result.response).not.toContain('🔧');
      expect(result.response).not.toContain('SYNTHETIC_PRIVATE_ERROR');
      expect(result.confidence).toBe(0);
      expect(result.actions).toEqual([]);
      expect(report).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      expect(result.proactiveTasks).toEqual({ available: false, total: null, resolved: null, avgResolutionTime: null });
      expect(volitionEngine.getErrorStats()).toEqual(result.proactiveTasks);
    });
  });

  describe('Permission Enforcement', () => {
    it('should enforce permissions before operations', () => {
      const actor = { id: 'user-1', permissions: ['patient:delete'] };
      expect(() => requirePermission(actor, 'patient:delete')).not.toThrow();
    });

    it('should reject unauthorized operations', () => {
      const actor = { id: 'user-1', permissions: ['patient:delete'] };
      expect(() => requirePermission(actor, 'role:change')).toThrow();
    });
  });
});
