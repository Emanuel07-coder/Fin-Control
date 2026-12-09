import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;
// Hash descartável usado apenas para igualar o tempo de resposta quando o
// e-mail não existe, reduzindo enumeração de contas por timing.
export const DUMMY_PASSWORD_HASH = '$2a$12$QzueRsNPEbK1YZmTYYRlauTYRGTHI9bthgifdXh77B35LHo6PmqS2';

export const hashPassword = async (password: string): Promise<string> =>
  bcrypt.hash(password, SALT_ROUNDS);

export const comparePassword = async (password: string, hashed: string): Promise<boolean> => {
  try {
    return await bcrypt.compare(password, hashed);
  } catch {
    return false;
  }
};
