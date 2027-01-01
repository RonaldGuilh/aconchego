import { useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Field, Notice, Screen, Small, Title } from '../components/ui';
import { friendlyError } from '../lib/backend';
import { DEMO_CODE } from '../lib/backend.demo';
import { backend, demoBackend } from '../lib/index';

export default function Entrar() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen>
      <View style={{ maxWidth: 520, width: '100%', alignSelf: 'center', paddingTop: 24 }}>
        <Title sub="O álbum privado da família. Só quem você aprovar vê as fotos.">Aconchego</Title>
        {backend.demo ? (
          <Notice tone="info">
            <Body>Esta é a versão de demonstração: nada sai deste aparelho. Use qualquer e-mail e o código {DEMO_CODE}.</Body>
          </Notice>
        ) : null}
        {!sent ? (
          <>
            <Field label="Seu e-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="nome@exemplo.com" error={error} />
            <Button
              label="Receber código por e-mail"
              disabled={!email.includes('@')}
              onPress={async () => {
                setError(null);
                try {
                  await backend.sendCode(email.trim());
                  setSent(true);
                } catch (e) {
                  setError(friendlyError(e));
                }
              }}
            />
            <Small style={{ marginTop: 12 }}>Sem senha: enviamos um código de 6 números para o seu e-mail.</Small>
          </>
        ) : (
          <>
            <Body style={{ marginBottom: 12 }}>Enviamos um código para {email}. Digite abaixo.</Body>
            <Field label="Código" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="000000" error={error} />
            <Button
              label="Entrar"
              disabled={code.length !== 6}
              onPress={async () => {
                setError(null);
                try {
                  await backend.verifyCode(email.trim(), code);
                } catch (e) {
                  setError(friendlyError(e));
                }
              }}
            />
            <Button label="Usar outro e-mail" kind="soft" style={{ marginTop: 10 }} onPress={() => { setSent(false); setCode(''); setError(null); }} />
          </>
        )}
        {demoBackend ? (
          <Button label="Ver família de exemplo" kind="soft" style={{ marginTop: 28 }} onPress={() => demoBackend?.seed()} accessibilityHint="Entra na demonstração com dois filhos e fotos de exemplo" />
        ) : null}
      </View>
    </Screen>
  );
}
