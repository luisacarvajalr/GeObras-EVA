#!/bin/bash
# ===========================================
# GeObras - Carga de capas con shp2pgsql (como en el Taller 1)
# Ejecutar en la terminal de la maquina virtual:
#   bash ~/mv-geo/PF/sql/02_cargar_capas.sh
# ===========================================
cd ~/mv-geo/PF/DATOS

# 1. Municipios del DANE (MGN 2025, WGS84 = EPSG:4326)
echo "Cargando municipios (MGN 2025)..."
shp2pgsql -s 4326 -W UTF-8 -D Municipios/MGN_ADM_MPIO_GRAFICO tmp_mgn_mpio > tmp_mgn_mpio.sql
psql -U user -d geobras -q -f tmp_mgn_mpio.sql

# 2. Puntos GNSS de obra (MAGNA-SIRGAS EPSG:4686 -> WGS84 EPSG:4326)
for c in guabas la_union paila_arriba la_voragine puente_rojo puente_palo el_carmelo; do
  echo "Cargando puntos GNSS: $c"
  shp2pgsql -s 4686:4326 -t 3DZ -W UTF-8 -D GNSS/$c tmp_gnss_$c > tmp_gnss_$c.sql
  psql -U user -d geobras -q -f tmp_gnss_$c.sql
done

rm -f tmp_*.sql
echo "Capas cargadas."
