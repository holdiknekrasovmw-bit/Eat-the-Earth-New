/* Static vehicles. Local origin is on the ground between the bumpers.
 * The car faces positive Z and all dimensions are in metres. */
import {group} from './cars-form.js'
import {sectionPlan,body,paintBody} from './cars-body.js'
import {wheels} from './cars-wheels.js'
import {cabin} from './cars-cabin.js'
import {lamps} from './cars-lamps.js'

export function buildCar(parent,{type='hatch',color=0xdc2527,plate='EJX 624'}={},panels=null){
 const c=sectionPlan(type,color,plate)
 const car=group(parent,'Parked '+type)
 // A second car of the same model uses the same panel contours and
 // glass. Only hold the shell until the street has finished batching.
 // Tires, food slots, lights and both registration plates are separate.
 if(panels?.type===type){
  for(const child of panels.shell.children)car.add(child.clone())
  car.traverse(o=>{
   if(o.material===panels.paint)o.material=c.paint
   if(o.material===panels.recess)o.material=c.recess
  })
 }else{
  body(car,c)
  cabin(car,c)
  if(panels)Object.assign(panels,{type,paint:c.paint,recess:c.recess,shell:car.clone()})
 }
 wheels(car,c)
 lamps(car,c)
 paintBody(car,c)
 return car
}
