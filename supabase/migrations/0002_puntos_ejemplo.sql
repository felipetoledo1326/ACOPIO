-- Puntos de ejemplo (mismos IDs que la app en modo local). Reemplázalos por los reales.
insert into puntos (id, nombre, direccion, comuna, materiales) values
  ('0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0001', 'Punto Limpio Plaza Ñuñoa', 'Av. Irarrázaval 3550', 'Ñuñoa', '{Cartón,Papel,PET,Latas}'),
  ('0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0002', 'Campana Irarrázaval 3400', 'Av. Irarrázaval 3400', 'Ñuñoa', '{Vidrio}'),
  ('0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0003', 'Contenedor Villa Olímpica', 'Av. Grecia 2350', 'Ñuñoa', '{PET,Latas,Tetra}'),
  ('0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0004', 'Punto Limpio Estadio Nacional', 'Av. Grecia 2001', 'Ñuñoa', '{PET,Latas,Cartón}'),
  ('0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0005', 'Campana Macul 4800', 'Av. Macul 4800', 'Macul', '{Vidrio}'),
  ('0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0006', 'Punto Limpio Peñalolén', 'Av. Grecia 8735', 'Peñalolén', '{Cartón,Papel,PET}')
on conflict (id) do nothing;
