import { render } from '@react-email/components';
import assert from 'node:assert/strict';
import { EmailChangeEmail } from '../src/lib/email-templates/email-change';
import { InviteEmail } from '../src/lib/email-templates/invite';
import { MagicLinkEmail } from '../src/lib/email-templates/magic-link';
import { ReauthenticationEmail } from '../src/lib/email-templates/reauthentication';
import { RecoveryEmail } from '../src/lib/email-templates/recovery';
import { SignupEmail } from '../src/lib/email-templates/signup';
const input={siteName:'Test Pharmacy',siteUrl:'https://example.invalid',confirmationUrl:'https://example.invalid/verify',email:'a@example.invalid',oldEmail:'old@example.invalid',newEmail:'new@example.invalid',recipient:'recipient@example.invalid',token:'123456'};
for(const [name,element] of [
['email-change',EmailChangeEmail(input)],['invite',InviteEmail(input)],['magic-link',MagicLinkEmail(input)],['reauthentication',ReauthenticationEmail(input)],['recovery',RecoveryEmail(input)],['signup',SignupEmail(input)]
] as const){
  const html=await render(element);
  assert.ok(html.includes('Test Pharmacy'));
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes(name==='reauthentication'?'123456':'https://example.invalid/verify'));
  console.log(name, 'rendered without sending email');
}
