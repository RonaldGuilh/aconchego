import { Redirect } from 'expo-router';

// Endereço desconhecido (ou a prévia aberta num caminho diferente): volta para o Início.
export default function NotFound() {
  return <Redirect href="/" />;
}
