import { auth_provider, user_role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { config } from '../src/config';
import { prisma } from '../src/prisma/client';
import { doctorsService } from '../src/modules/doctors/doctors.service';

const DOCTOR_PASSWORD = 'Doctor@123';
const ADMIN_PASSWORD = 'Admin@123';
const ADMIN_EMAIL = 'admin@admin.local';

interface DoctorSeed {
  name: string;
  email: string;
  specializationName: string;
  license: string;
  qualification: string;
  experienceYears: number;
  fee: number;
}

const DOCTORS: DoctorSeed[] = [
  {
    name: 'Dr. Sarah Rahman',
    email: 'sarah@doctor.local',
    specializationName: 'Cardiology',
    license: 'BMDC-1001',
    qualification: 'MBBS, MD (Cardiology)',
    experienceYears: 12,
    fee: 800,
  },
  {
    name: 'Dr. Tanvir Hasan',
    email: 'tanvir@doctor.local',
    specializationName: 'Dermatology',
    license: 'BMDC-1002',
    qualification: 'MBBS, DDV',
    experienceYears: 8,
    fee: 600,
  },
  {
    name: 'Dr. Arif Chowdhury',
    email: 'arif@doctor.local',
    specializationName: 'Neurology',
    license: 'BMDC-1003',
    qualification: 'MBBS, MD (Neurology)',
    experienceYears: 14,
    fee: 1200,
  },
  {
    name: 'Dr. Nusrat Jahan',
    email: 'nusrat@doctor.local',
    specializationName: 'Pediatrics',
    license: 'BMDC-1004',
    qualification: 'MBBS, DCH',
    experienceYears: 9,
    fee: 700,
  },
  {
    name: 'Dr. Mahmudul Karim',
    email: 'mahmudul@doctor.local',
    specializationName: 'Orthopedics',
    license: 'BMDC-1005',
    qualification: 'MBBS, MS (Orthopedics)',
    experienceYears: 15,
    fee: 1100,
  },
  {
    name: 'Dr. Fatema Akter',
    email: 'fatema@doctor.local',
    specializationName: 'Cardiology',
    license: 'BMDC-1006',
    qualification: 'MBBS, FCPS (Cardiology)',
    experienceYears: 10,
    fee: 900,
  },
  {
    name: 'Dr. Rakibul Islam',
    email: 'rakibul@doctor.local',
    specializationName: 'Dermatology',
    license: 'BMDC-1007',
    qualification: 'MBBS, DDV',
    experienceYears: 6,
    fee: 550,
  },
  {
    name: 'Dr. Sharmin Sultana',
    email: 'sharmin@doctor.local',
    specializationName: 'Neurology',
    license: 'BMDC-1008',
    qualification: 'MBBS, MD (Neurology)',
    experienceYears: 11,
    fee: 1000,
  },
  {
    name: 'Dr. Imran Hossain',
    email: 'imran@doctor.local',
    specializationName: 'Pediatrics',
    license: 'BMDC-1009',
    qualification: 'MBBS, DCH',
    experienceYears: 7,
    fee: 650,
  },
  {
    name: 'Dr. Kamrul Hasan',
    email: 'kamrul@doctor.local',
    specializationName: 'Orthopedics',
    license: 'BMDC-1010',
    qualification: 'MBBS, MS (Orthopedics)',
    experienceYears: 13,
    fee: 1050,
  },
  {
    name: 'Dr. Ayesha Siddiqua',
    email: 'ayesha@doctor.local',
    specializationName: 'Cardiology',
    license: 'BMDC-1011',
    qualification: 'MBBS, MD (Cardiology)',
    experienceYears: 16,
    fee: 1300,
  },
  {
    name: 'Dr. Shahidul Alam',
    email: 'shahidul@doctor.local',
    specializationName: 'Dermatology',
    license: 'BMDC-1012',
    qualification: 'MBBS, DDV',
    experienceYears: 18,
    fee: 750,
  },
  {
    name: 'Dr. Tania Rahman',
    email: 'tania@doctor.local',
    specializationName: 'Neurology',
    license: 'BMDC-1013',
    qualification: 'MBBS, FCPS (Neurology)',
    experienceYears: 5,
    fee: 950,
  },
  {
    name: 'Dr. Biplab Kumar',
    email: 'biplab@doctor.local',
    specializationName: 'Pediatrics',
    license: 'BMDC-1014',
    qualification: 'MBBS, DCH',
    experienceYears: 20,
    fee: 800,
  },
  {
    name: 'Dr. Nasrin Akter',
    email: 'nasrin@doctor.local',
    specializationName: 'Orthopedics',
    license: 'BMDC-1015',
    qualification: 'MBBS, MS (Orthopedics)',
    experienceYears: 4,
    fee: 900,
  },
];

async function seedSpecializations() {
  const specs = [
    'Cardiology',
    'Dermatology',
    'Neurology',
    'Orthopedics',
    'Pediatrics',
  ];
  const result = new Map<string, string>();
  for (const name of specs) {
    const spec = await prisma.specialization.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    result.set(name, spec.id);
  }
  return result;
}

async function seedDoctor(seed: DoctorSeed, specializationId: string) {
  let user = await prisma.user.findUnique({ where: { email: seed.email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: seed.name,
        email: seed.email,
        password_hash: await bcrypt.hash(DOCTOR_PASSWORD, config.auth.bcryptRounds),
        role: user_role.DOCTOR,
        is_verified: true,
        is_active: true,
        auth_accounts: {
          create: { provider: auth_provider.LOCAL, provider_account_id: seed.email },
        },
      },
    });
  }

  const profile = await prisma.doctorProfile.upsert({
    where: { user_id: user.id },
    update: {
      specialization_id: specializationId,
      medical_license_number: seed.license,
      qualification: seed.qualification,
      experience_years: seed.experienceYears,
      consultation_fee: seed.fee,
      is_approved: true,
    },
    create: {
      user_id: user.id,
      specialization_id: specializationId,
      medical_license_number: seed.license,
      qualification: seed.qualification,
      experience_years: seed.experienceYears,
      consultation_fee: seed.fee,
      is_approved: true,
    },
  });

  // Weekday availability 09:00–13:00, 30-minute slots (idempotent by clearing first).
  await prisma.doctorAvailability.deleteMany({ where: { doctor_id: profile.id } });
  for (let day = 1; day <= 5; day += 1) {
    await prisma.doctorAvailability.create({
      data: {
        doctor_id: profile.id,
        day_of_week: day,
        start_time: new Date('1970-01-01T09:00:00.000Z'),
        end_time: new Date('1970-01-01T13:00:00.000Z'),
        slot_duration_minutes: 30,
      },
    });
  }

  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const generated = await doctorsService.generateSlots(profile.id, {
    start_date: fmt(start),
    end_date: fmt(end),
  });
  console.log(`Seeded doctor ${seed.email} (profile ${profile.id}), slots created: ${generated.created}`);
  return profile;
}

async function seedAdmin() {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, config.auth.bcryptRounds);
  const existing = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: user_role.ADMIN,
        is_verified: true,
        is_active: true,
      },
    });
  } else {
    await prisma.user.create({
      data: {
        name: 'System Admin',
        email: ADMIN_EMAIL,
        password_hash: passwordHash,
        role: user_role.ADMIN,
        is_verified: true,
        is_active: true,
        auth_accounts: {
          create: { provider: auth_provider.LOCAL, provider_account_id: ADMIN_EMAIL },
        },
      },
    });
  }

  console.log(`Seeded admin ${ADMIN_EMAIL} (password: ${ADMIN_PASSWORD})`);
}

async function main() {
  await seedAdmin();
  const specializations = await seedSpecializations();
  for (const seed of DOCTORS) {
    const specId = specializations.get(seed.specializationName);
    if (!specId) throw new Error(`Missing specialization ${seed.specializationName}`);
    await seedDoctor(seed, specId);
  }
  console.log('Seed complete. Doctor password for all seeded doctors:', DOCTOR_PASSWORD);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
