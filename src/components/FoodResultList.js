import React from 'react';
import { Text } from './AppText';
import styles from '../style/components/FoodResultListStyles';

/**
 * Food search results in server order: real matches first, then foods whose name is only
 * spelled like the query (`similar`), under their own heading so they don't pass for matches.
 */
export default function FoodResultList({ foods, renderFood, headingStyle }) {
  const matches = foods.filter((food) => !food.similar);
  const similar = foods.filter((food) => food.similar);
  return (
    <>
      {matches.map(renderFood)}
      {similar.length > 0 && matches.length === 0 && (
        <Text style={[styles.noMatch, headingStyle]}>ไม่พบชื่อที่ตรงกับคำค้น</Text>
      )}
      {similar.length > 0 && (
        <Text style={[styles.heading, headingStyle]} accessibilityRole="header">ใกล้เคียงกับคำค้น</Text>
      )}
      {similar.map(renderFood)}
    </>
  );
}
