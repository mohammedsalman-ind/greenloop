import { requireThat, text } from '../validation.mjs';
import {
  generateNablCertificate,
  calculateNablValuationUplift,
  createSamplePickupBooking,
  NABL_PARTNER_LABS,
} from '../../../shared/domain/nablLabCertification.ts';

export function createLabTestService({ datasetModel, datasetService, userModel }) {
  const own = (id, user) => {
    text(id, 'record ID', 250);
    const owner = datasetModel.ownerId(id);
    requireThat(!owner || owner === user.id, 'You do not have permission to change this record.', 403);
  };

  return {
    getPartnerLabs() {
      return NABL_PARTNER_LABS;
    },

    getLabTestStatus(materialId) {
      text(materialId, 'material ID', 250);
      const dataset = datasetModel.load();
      const material = dataset.materials.find(m => m.id === materialId && !m.archivedAt);
      requireThat(material, 'Material passport not found.', 404);

      const valuation = calculateNablValuationUplift({
        type: material.type,
        name: material.name,
        quantityT: material.quantityT,
        pricePerT: material.pricePerT,
      });

      return {
        materialId: material.id,
        materialName: material.name || material.type,
        materialType: material.type,
        quantityT: material.quantityT,
        currentPricePerT: material.pricePerT,
        nablCertification: material.nablCertification || null,
        valuation,
        partnerLabs: NABL_PARTNER_LABS,
      };
    },

    requestSamplePickup(user, input) {
      requireThat(input && typeof input === 'object', 'Invalid sample pickup input.');
      const materialId = text(input.materialId, 'material ID', 250);
      own(materialId, user);

      return datasetModel.transaction(() => {
        const dataset = datasetModel.load();
        const material = dataset.materials.find(m => m.id === materialId && !m.archivedAt);
        requireThat(material, 'Material passport not found.', 404);

        const labId = input.labId ? text(input.labId, 'lab ID', 100) : 'shriram-institute';
        const siteLocation = input.siteLocation ? text(input.siteLocation, 'site location', 500) : (material.surveyNotes || 'Demolition Project Yard, Delhi/NCR');
        const phone = input.siteContactPhone ? text(input.siteContactPhone, 'contact phone', 30) : '+91 98100 12345';
        const preferredDate = input.preferredPickupDate ? text(input.preferredPickupDate, 'pickup date', 50) : new Date(Date.now() + 86400000).toISOString().slice(0, 10);

        const booking = createSamplePickupBooking({
          materialId: material.id,
          materialName: material.name || material.type,
          materialType: material.type,
          quantityT: material.quantityT,
          siteLocation,
          siteContactPhone: phone,
          preferredPickupDate: preferredDate,
          labId,
        });

        const valuation = calculateNablValuationUplift({
          type: material.type,
          name: material.name,
          quantityT: material.quantityT,
          pricePerT: material.pricePerT,
        });

        const isSteel = (material.type || '').toLowerCase() === 'steel';
        const testStandard = isSteel ? 'IS 1786:2008 Grade Fe-500D' : 'IS 383:2016 Recycled Concrete Aggregate';

        const pendingCert = {
          certificateId: booking.certificateId,
          materialId: material.id,
          materialName: material.name || material.type,
          materialType: material.type,
          status: 'pickup_requested',
          requestedAt: new Date().toISOString(),
          scheduledPickupDate: preferredDate,
          labId: booking.lab.id,
          labName: booking.lab.name,
          labAccreditationNo: booking.lab.accreditationNo,
          labAddress: booking.lab.address,
          testStandard,
          sample: booking.sample,
          isCompliant: false,
          conformanceDeclaration: `Lab sample collection scheduled for ${preferredDate}. Technician ${booking.sample.technicianName} assigned with chain-of-custody barcode ${booking.sample.chainOfCustodyBarcode}.`,
          statutoryIndemnityClause: 'Testing pending lab analysis. Full indemnity under IS 456 / IS 1786 active upon certification issue.',
          unverifiedScrapPricePerT: valuation.unverifiedScrapPricePerT,
          certifiedStructuralPricePerT: valuation.certifiedStructuralPricePerT,
          valueUpliftPercent: valuation.valueUpliftPercent,
          valueUpliftPerT: valuation.valueUpliftPerT,
          totalLotUpliftRupees: valuation.totalLotUpliftRupees,
          testFeeRupees: booking.pickupFeeRupees,
        };

        const updatedMaterial = {
          ...material,
          nablCertification: pendingCert,
        };

        const highest = dataset.events.reduce((max, item) => Math.max(max, Number(/^EV-(\d+)$/.exec(item.id)?.[1] ?? 0)), 0);
        const event = {
          id: `EV-${String(highest + 1).padStart(3, '0')}`,
          at: new Date().toISOString(),
          kind: 'material.nabl_pickup_scheduled',
          actor: { kind: 'contractor', name: user.name || user.email },
          summary: `Scheduled NABL lab sample pickup (₹800) for ${material.name || material.id} with ${booking.lab.name}`,
          subjectIds: [material.id, material.projectId],
        };

        datasetModel.save({
          ...dataset,
          materials: dataset.materials.map(m => m.id === material.id ? updatedMaterial : m),
          events: [...dataset.events, event],
        });

        return {
          success: true,
          booking,
          certification: pendingCert,
          message: `NABL sample pickup scheduled for ${preferredDate}. Lab technician assigned.`,
        };
      });
    },

    completeLabTest(user, input) {
      requireThat(input && typeof input === 'object', 'Invalid lab test completion input.');
      const materialId = text(input.materialId, 'material ID', 250);
      own(materialId, user);

      return datasetModel.transaction(() => {
        const dataset = datasetModel.load();
        const material = dataset.materials.find(m => m.id === materialId && !m.archivedAt);
        requireThat(material, 'Material passport not found.', 404);

        const cert = generateNablCertificate({
          materialId: material.id,
          materialName: material.name || material.type,
          materialType: material.type,
          quantityT: material.quantityT,
          siteLocation: material.surveyNotes || 'Delhi/NCR',
          labId: input.labId || material.nablCertification?.labId || 'shriram-institute',
          customRebarMetrics: input.rebarMetrics,
          customAggregateMetrics: input.aggregateMetrics,
        });

        // If compliant, upgrade price & grade
        const upgradedPrice = cert.isCompliant && cert.certifiedStructuralPricePerT > (material.pricePerT || 0)
          ? cert.certifiedStructuralPricePerT
          : material.pricePerT;

        const upgradedGrade = cert.isCompliant && (material.type || '').toLowerCase() === 'steel'
          ? 'A'
          : material.grade;

        const isCompliantBadge = cert.isCompliant
          ? ((material.type || '').toLowerCase() === 'steel' ? 'NABL Fe-500D Certified' : 'NABL IS 383 Certified')
          : 'NABL Tested (Substandard)';

        const existingBadges = material.specificationBadges || [];
        const nextBadges = [...new Set([...existingBadges, isCompliantBadge])];

        const evidenceItem = {
          id: `EVD-NABL-${Date.now()}`,
          kind: 'lab-report',
          label: `Official NABL Test Certificate - ${cert.testStandard} (${cert.labName})`,
          recordedAt: new Date().toISOString(),
          status: cert.isCompliant ? 'valid' : 'rejected',
          notes: cert.conformanceDeclaration,
          metadata: {
            certificateId: cert.certificateId,
            labAccreditationNo: cert.labAccreditationNo,
            verifiedByScientist: cert.verifiedByScientist,
            isCompliant: cert.isCompliant,
          },
        };

        const updatedMaterial = {
          ...material,
          pricePerT: upgradedPrice,
          grade: upgradedGrade,
          specificationBadges: nextBadges,
          nablCertification: cert,
          evidence: [...(material.evidence || []).filter(e => !e.label?.includes('Official NABL Test Certificate')), evidenceItem],
          verificationStatus: cert.isCompliant ? 'verified' : material.verificationStatus,
        };

        const highest = dataset.events.reduce((max, item) => Math.max(max, Number(/^EV-(\d+)$/.exec(item.id)?.[1] ?? 0)), 0);
        const event = {
          id: `EV-${String(highest + 1).padStart(3, '0')}`,
          at: new Date().toISOString(),
          kind: 'material.nabl_certified',
          actor: { kind: 'contractor', name: user.name || user.email },
          summary: `NABL certificate issued for ${material.name || material.id}: ${cert.conformanceDeclaration}`,
          subjectIds: [material.id, material.projectId],
        };

        datasetModel.save({
          ...dataset,
          materials: dataset.materials.map(m => m.id === material.id ? updatedMaterial : m),
          events: [...dataset.events, event],
        });

        return {
          success: true,
          certification: cert,
          updatedMaterial,
          message: cert.isCompliant
            ? `NABL certification successful! Material verified as ${cert.testStandard}. Price upgraded to ₹${upgradedPrice}/t.`
            : `Test complete. Material failed IS code compliance: ${cert.conformanceDeclaration}`,
        };
      });
    },
  };
}

