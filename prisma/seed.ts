import { auth_provider, user_role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { config } from '../src/config';
import { prisma } from '../src/prisma/client';
import { doctorsService } from '../src/modules/doctors/doctors.service';

const DOCTOR_PASSWORD = 'Doctor@123';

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
];

async function seedSpecializations() {
  const specs = ['Cardiology', 'Dermatology'];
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

async function main() {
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
