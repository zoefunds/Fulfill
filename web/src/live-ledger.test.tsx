// @vitest-environment jsdom
// Read-only live integration; no wallet signing or fabricated transaction state.
import React from 'react';
import { it,expect,vi,afterEach } from 'vitest';
import { render,screen,cleanup } from '@testing-library/react';
import { MemoryRouter,Route,Routes } from 'react-router-dom';
import { Deliveries } from './Deliveries';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it.skipIf(import.meta.env.VITE_FULFILL_LIVE_TEST!=='1')('reads shared batches from deployed companion and core',async()=>{
 vi.stubGlobal('Uint8Array',Object.getPrototypeOf(new TextEncoder().encode('')).constructor);
 vi.stubGlobal('localStorage',{getItem:()=>null});
 const id='f02e1925186f696cb4db97bac2b5186a38614bf429284f1e5a7af77c0be1d0e3';
 render(<MemoryRouter initialEntries={[`/orders/${id}/deliveries`]}><Routes><Route path="/orders/:id/deliveries" element={<Deliveries wallet="" connect={async()=>{}}/>}/></Routes></MemoryRouter>);
 expect(await screen.findByText('Test cartons - batch 01',{}, {timeout:30000})).toBeTruthy();
 expect(screen.getByText('Download spreadsheet (CSV)')).toBeTruthy();
 expect(screen.queryByRole('alert')).toBeNull();
},40000);
