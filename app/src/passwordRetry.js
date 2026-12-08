// Repite la extracción pidiendo la contraseña mientras falte o sea incorrecta.
// extract(password) rechaza con code 'password'; ask(wrong) resuelve null si la persona desiste.
// La contraseña vive solo en memoria durante la importación.
export async function withPassword(extract, ask) {
  let password = null;
  for (;;) {
    try {
      return await extract(password);
    } catch (e) {
      if (e.code !== 'password') throw e;
      password = await ask(password !== null);
      if (password === null) throw e;
    }
  }
}
