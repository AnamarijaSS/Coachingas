// AI pomoč samo predlaga. Pošlje, shrani ali doda v koledar vedno starš sam.
import { invokeFn } from './functions';
import type { Expense } from './types';

type Out<T> = { rezultat: T; preostanek: number };

export type Predlog = { besedilo: string; opomba: string };
export type Bistvo = { bistvo: string; vprasanja: string[]; roki: string[]; odgovor_potreben: boolean };
export type Racun = { opis: string; znesek: string; datum: string; kategorija: Expense['category'] };
export type NajdenDogodek = {
  naslov: string;
  datum: string;
  ura: string;
  kategorija: 'school' | 'health' | 'activity' | 'other';
  otrok: string;
  opomba: string;
};

export const AI_LABEL = 'Predlog pripravi AI. Pošlje se samo, kar potrdite vi.';

export function predlagaj(besedilo: string, kontekst?: string) {
  return invokeFn<Out<Predlog>>('ai', { task: 'predlog', besedilo, kontekst: kontekst ?? '' });
}

export function bistvo(messageId: string) {
  return invokeFn<Out<Bistvo>>('ai', { task: 'bistvo', message_id: messageId });
}

export function preberiRacun(slika: string, vrsta: string) {
  return invokeFn<Out<Racun>>('ai', { task: 'racun', slika, vrsta });
}

export function preberiObvestilo(besedilo: string, otroci: string[]) {
  return invokeFn<Out<{ dogodki: NajdenDogodek[] }>>('ai', { task: 'obvestilo', besedilo, otroci });
}
