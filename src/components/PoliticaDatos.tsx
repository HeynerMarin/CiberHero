'use client'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

export function PoliticaDatos() {
  return (
    <Dialog>
      <DialogTrigger className="text-emerald-400 hover:underline font-semibold text-left inline p-0 h-auto bg-transparent border-none cursor-pointer">
        Política de Tratamiento de Datos Personales
      </DialogTrigger>
      <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">Política de Tratamiento de Datos Personales</DialogTitle>
          <DialogDescription className="text-slate-400">
            Proyecto CiberHéroe - ESEIT
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm text-slate-300 mt-4">
          <div>
            <h3 className="font-bold text-white mb-2">1. Responsables del tratamiento</h3>
            <p>Son responsables del tratamiento de los datos personales recolectados en el marco del proyecto CiberHéroe:</p>
            <ul className="list-disc pl-5 mt-1">
              <li>Laura Hernández.</li>
              <li>Heyner Marín.</li>
            </ul>
            <p className="mt-2">Ambos actúan en calidad de responsables del tratamiento de datos personales para efectos del proyecto de grado CiberHéroe, desarrollado en el marco de la ESEIT (Escuela Superior de Empresa, Ingeniería y Tecnología).</p>
            <p className="mt-2 font-semibold">Correos electrónicos de contacto:</p>
            <ul className="list-disc pl-5">
              <li>hmarinramirez@alumnoeseit.edu.co</li>
              <li>lhernandezcruz@alumnoeseit.edu.co</li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">2. Marco normativo</h3>
            <p>Esta política se expide en cumplimiento del artículo 15 de la Constitución Política de Colombia, la Ley Estatutaria 1581 de 2012, el Decreto Reglamentario 1377 de 2013 y demás normas que los modifiquen, complementen o sustituyan.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">3. Definiciones</h3>
            <p>Para efectos de esta política se tendrán en cuenta las siguientes definiciones:</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li><strong>Dato personal:</strong> cualquier información vinculada o que pueda asociarse a una o varias personas naturales determinadas o determinables.</li>
              <li><strong>Titular:</strong> persona natural cuyos datos personales son objeto de tratamiento.</li>
              <li><strong>Tratamiento:</strong> cualquier operación sobre datos personales, tal como recolección, almacenamiento, uso, circulación o supresión.</li>
              <li><strong>Responsable del tratamiento:</strong> persona que decide sobre la base de datos y/o el tratamiento de los datos.</li>
              <li><strong>Autorización:</strong> consentimiento previo, expreso e informado del titular para llevar a cabo el tratamiento de sus datos personales.</li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">4. Datos personales recolectados</h3>
            <p>En el marco de la participación en CiberHéroe podrán recolectarse los siguientes datos personales:</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>Rango de edad.</li>
              <li>Nivel de escolaridad.</li>
              <li>Número de teléfono, como consecuencia del uso de WhatsApp como canal de interacción.</li>
              <li>Nombre, para efectos de identificación en los instrumentos de evaluación (pre-test y post-test).</li>
              <li>Respuestas suministradas en el pre-test, el post-test y las encuestas de percepción y experiencia.</li>
            </ul>
            <p className="mt-2">No se recolectarán datos sensibles (origen racial o étnico, orientación política, convicciones religiosas o filosóficas, afiliación sindical, datos de salud, datos biométricos, entre otros) ni datos financieros, contraseñas o credenciales de acceso a cuentas personales.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">5. Finalidades del tratamiento</h3>
            <p>Los datos personales recolectados serán utilizados para las siguientes finalidades:</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>Desarrollar, ejecutar y evaluar las actividades educativas del proyecto CiberHéroe.</li>
              <li>Analizar el nivel de conocimiento en ciberseguridad antes y después de la experiencia (pre-test y post-test).</li>
              <li>Adaptar los escenarios y el contenido narrativo al perfil de los participantes (rango de edad y nivel de escolaridad).</li>
              <li>Contactar a los participantes a través de WhatsApp para el desarrollo de las actividades del proyecto.</li>
              <li>Elaborar el análisis, los resultados y las conclusiones del proyecto de grado.</li>
              <li>Medir la percepción y satisfacción de los participantes mediante encuestas.</li>
            </ul>
            <p className="mt-2">Los datos no serán utilizados para fines comerciales, publicitarios ni serán vendidos, cedidos o transferidos a terceros distintos de los responsables del tratamiento, salvo obligación legal.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">6. Datos de menores de edad</h3>
            <p>Cuando un participante sea menor de edad, la autorización para el tratamiento de sus datos personales deberá ser otorgada por su padre, madre o acudiente, previa entrega de la información establecida en esta política.</p>
            <p className="mt-2">El tratamiento de los datos de niños, niñas y adolescentes respetará su interés superior y sus derechos fundamentales, y se limitará a las finalidades educativas descritas en esta política.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">7. Derechos de los titulares</h3>
            <p>Los titulares de los datos personales tienen derecho a:</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>Conocer, actualizar y rectificar sus datos personales.</li>
              <li>Solicitar prueba de la autorización otorgada.</li>
              <li>Ser informados sobre el uso dado a sus datos personales.</li>
              <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC) por infracciones a la normativa de protección de datos.</li>
              <li>Revocar la autorización y/o solicitar la supresión del dato, cuando no exista un deber legal o contractual que impida su eliminación.</li>
              <li>Acceder de forma gratuita a sus datos personales objeto de tratamiento.</li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">8. Procedimiento para consultas y reclamos</h3>
            <p>Los titulares o sus causahabientes podrán presentar consultas o reclamos relacionados con sus datos personales a través de los correos electrónicos indicados en el numeral 1.</p>
            <p className="mt-1">Las consultas serán atendidas en un término máximo de diez (10) días hábiles. Los reclamos serán resueltos en un término máximo de quince (15) días hábiles contados a partir del día siguiente a la fecha de su recibo.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">9. Autorización del titular</h3>
            <p>La recolección y tratamiento de los datos personales requiere la autorización previa, expresa e informada del titular (o de su padre, madre o acudiente, en caso de ser menor de edad), la cual se solicitará mediante el consentimiento informado del proyecto, de manera previa e independiente a la aceptación de los Términos y Condiciones de uso de la plataforma.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">10. Seguridad de la información</h3>
            <p>Los responsables del tratamiento adoptarán las medidas técnicas, humanas y administrativas razonables para proteger los datos personales recolectados contra acceso no autorizado, pérdida, alteración o uso indebido, de acuerdo con el alcance propio de un proyecto académico.</p>
            <p className="mt-1">Únicamente los responsables del tratamiento y, cuando corresponda, el equipo académico o los directores del proyecto que requieran los datos para fines de evaluación, tendrán acceso a la información recolectada.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">11. Vigencia de la base de datos</h3>
            <p>Los datos personales serán conservados durante el periodo de desarrollo, piloto y evaluación del proyecto CiberHéroe, y por el tiempo adicional que sea necesario para efectos de sustentación y evaluación académica del proyecto de grado. Una vez cumplida dicha finalidad, y salvo obligación legal de conservación, los datos serán eliminados o anonimizados.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">12. Modificaciones</h3>
            <p>Esta política podrá ser modificada en cualquier momento. Las modificaciones sustanciales serán informadas a los titulares a través de los canales disponibles del proyecto.</p>
          </div>

          <div>
            <h3 className="font-bold text-white mb-2">13. Autoridad de vigilancia</h3>
            <p>La Superintendencia de Industria y Comercio (SIC) es la autoridad de control en materia de protección de datos personales en Colombia y podrá ser consultada en caso de que el titular considere vulnerados sus derechos.</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}