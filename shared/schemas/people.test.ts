import { describe, expect, it } from 'vitest';
import {
  createStudentSchema,
  createTeacherSchema,
  enrollStudentSchema,
  fileUploadUrlSchema,
  importBatchSchema,
  updateStudentSchema,
  updateTeacherSchema,
  withdrawStudentSchema,
} from './people.js';

describe('Phase 3 Zod Schemas', () => {
  it('validates create student schema with optional initial enrollment', () => {
    const valid = createStudentSchema.safeParse({
      admissionNo: 'P-14',
      fullName: 'Ayesha Khan',
      gender: 'F',
      dob: '2018-03-12',
      guardianName: 'Imran Khan',
      guardianPhone: '0300-1234567',
      address: 'House 12, Street 3, Lahore',
      familyId: 'fam-khan',
      admissionDate: '2024-08-01',
      sessionId: '2026-27',
      classId: 'grade-5',
      sectionId: '2026-27_grade-5_a',
      rollNo: 14,
    });
    expect(valid.success).toBe(true);

    const invalid = createStudentSchema.safeParse({
      admissionNo: '',
      fullName: 'A',
      gender: 'X',
      guardianName: '',
      guardianPhone: '',
    });
    expect(invalid.success).toBe(false);
  });

  it('validates teacher creation and update schemas', () => {
    const validTeacher = createTeacherSchema.safeParse({
      employeeId: 'T-007',
      fullName: 'Tariq Mehmood',
      phone: '0321-9876543',
      qualification: 'M.Sc. Mathematics',
      joiningDate: '2022-08-15',
    });
    expect(validTeacher.success).toBe(true);

    const validUpdate = updateTeacherSchema.safeParse({
      teacherId: 't-007',
      fullName: 'Tariq Mehmood',
      phone: '0321-9876543',
      status: 'active',
    });
    expect(validUpdate.success).toBe(true);

    const validStudentUpdate = updateStudentSchema.safeParse({
      studentId: 'p-14',
      fullName: 'Ayesha Khan',
      gender: 'F',
      guardianName: 'Imran Khan',
      guardianPhone: '0300-1234567',
      status: 'active',
    });
    expect(validStudentUpdate.success).toBe(true);
  });

  it('validates enroll and withdraw student schemas', () => {
    expect(
      enrollStudentSchema.safeParse({
        studentId: 'p-14',
        sessionId: '2026-27',
        classId: 'grade-5',
        sectionId: '2026-27_grade-5_a',
        rollNo: 14,
        electiveSubjectIds: ['computer-science'],
      }).success,
    ).toBe(true);

    expect(
      withdrawStudentSchema.safeParse({
        studentId: 'p-14',
        reason: 'Relocated to another city',
      }).success,
    ).toBe(true);
  });

  it('validates file upload request schema', () => {
    const validPhoto = fileUploadUrlSchema.safeParse({
      target: 'student-photo',
      studentId: 'p-14',
      fileName: 'photo.jpg',
      contentType: 'image/jpeg',
      size: 150_000,
    });
    expect(validPhoto.success).toBe(true);

    const validDoc = fileUploadUrlSchema.safeParse({
      target: 'student-document',
      studentId: 'p-14',
      documentType: 'birth-certificate',
      fileName: 'birth-cert.pdf',
      contentType: 'application/pdf',
      size: 1_200_000,
    });
    expect(validDoc.success).toBe(true);

    const validLogo = fileUploadUrlSchema.safeParse({
      target: 'school-logo',
      fileName: 'logo.png',
      contentType: 'image/png',
      size: 80_000,
    });
    expect(validLogo.success).toBe(true);
  });

  it('validates import batches up to 25 rows', () => {
    const validBatch = importBatchSchema.safeParse({
      sessionId: '2026-27',
      rows: [
        {
          admissionNo: 'P-101',
          fullName: 'Ali Raza',
          gender: 'male',
          guardianName: 'Raza Khan',
          guardianPhone: '0300-1111111',
          classId: 'grade-1',
          sectionName: 'A',
          rollNo: 1,
        },
      ],
    });
    expect(validBatch.success).toBe(true);
    if (validBatch.success) {
      expect(validBatch.data.rows[0].gender).toBe('M');
    }

    // Over 25 rows should fail
    const tooManyRows = importBatchSchema.safeParse({
      rows: Array.from({ length: 26 }, (_, i) => ({
        admissionNo: `P-${i}`,
        fullName: `Student ${i}`,
        gender: 'M',
      })),
    });
    expect(tooManyRows.success).toBe(false);
  });
});
